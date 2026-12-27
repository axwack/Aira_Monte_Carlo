/**
 * Splits a year's Roth conversion from the IRA money that pays its tax.
 * When cash and brokerage can't cover the tax, the rest comes out of the IRA, and that money is taxable
 * income too: it counts toward the bracket, the Medicare (IRMAA) limit and the tax bill, like the conversion.
 *
 * @param amount       dollars sized by the caller
 * @param isTotal      true: `amount` is all the taxable income there is room for, so the tax money comes out of it.
 *                     false (a pinned conversion): convert `amount` and take the tax money on top.
 * @param available    pre-tax balance left
 * @param addedTax     (income) => extra tax when that much ordinary income is added
 * @param outsideFunds money outside the IRA that can pay the tax (Infinity when the tax is withheld from the conversion)
 * @returns total: taxable income added; converted: the part that is a conversion; fromIra: the part spent on tax
 */
export function fundConversion({ amount, isTotal, available, addedTax, outsideFunds }) {
  let total = Math.max(0, Math.min(amount, available));
  const unpaid = (t) => Math.max(0, addedTax(t) - outsideFunds);
  if (!isTotal) {
    for (let i = 0; i < 40; i++) {   // each round adds tax on the last round's tax, so it settles
      const next = Math.min(available, amount + unpaid(total));
      const settled = Math.abs(next - total) < 0.5;
      total = next;
      if (settled) break;
    }
  }
  const tax = addedTax(total);
  const fromIra = Math.min(total, Math.max(0, tax - outsideFunds));
  return { total, converted: total - fromIra, tax, fromIra };
}
