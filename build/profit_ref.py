"""Reference implementation of the SellerOne profit model (used for the blog example and to test profit.js).

Per order PLACED, expected value, all money in rupees.
- Prices you type include GST. A GST-registered seller sells at P (GST included), pays GST on it, and claims input credit (ITC)
  on the product purchase and on shipping. An unregistered seller collects no GST and cannot claim credit.
- Delivered order  : net sale - product - shipping - packaging - ads - commission
- Returned order   : lose forward shipping + return shipping + packaging + ads (+ the damaged share of the product cost)
"""

def calc(C, P, S, K=0.0, A=0.0, g=5.0, reg=True, r=15.0, rship=0.0, d=0.0, m=0.0, sg=18.0):
    gf = g / 100.0 if reg else 0.0
    sf = sg / 100.0 if reg else 0.0
    out_gst = P * gf / (1 + gf)
    net = P - out_gst
    itc_p = C * gf / (1 + gf)
    Cx = C - itc_p
    Sx = S / (1 + sf)
    itc_s = S - Sx
    Rx = (rship if rship > 0 else S) / (1 + sf)
    comm = m / 100.0 * net
    D = net - Cx - Sx - K - A - comm                      # profit on a delivered order
    L = Sx + Rx + K + A + (d / 100.0) * Cx                # loss on a returned order
    rr = r / 100.0
    expected = (1 - rr) * D - rr * L
    return dict(out_gst=out_gst, net=net, itc_p=itc_p, itc_s=itc_s, Cx=Cx, Sx=Sx, Rx=Rx, comm=comm,
                delivered=D, returned_loss=L, profit=expected,
                margin=(expected / P * 100.0) if P else 0.0,
                roi=(expected / C * 100.0) if C else 0.0,
                breakeven_returns=(D / (D + L) * 100.0) if D > 0 and (D + L) > 0 else 0.0,
                gst_net=out_gst - itc_p - itc_s)


def price_for_margin(target, **kw):
    """Selling price that gives `target` % margin on price (profit is linear in price)."""
    k = dict(kw); k.pop("P", None)
    f = lambda P: calc(P=P, **k)["profit"]
    b = f(0.0)
    a = (f(1000.0) - b) / 1000.0           # profit = a*P + b
    t = target / 100.0
    if a <= t:                              # each extra rupee of price keeps less than the target share: unreachable
        return None
    P = b / (t - a)
    return P if P > 0 else None

if __name__ == "__main__":
    x = calc(C=150, P=249, S=55, K=6, A=0, g=5, r=15)
    for k, v in x.items(): print(f"{k:18s}{v:10.3f}")
    print("price for 15%:", price_for_margin(15, C=150, S=55, K=6, A=0, g=5, r=15))
