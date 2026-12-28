/**
 * _shared/customers.js — which customers row a Stripe customer id belongs to.
 *
 * Checkout uses customer_creation:"always", so Stripe mints a NEW cus_… id on
 * every purchase. A repeat buyer who is signed in (their browser sent a valid JWT
 * to /api/checkout) keeps one row: the new id is recorded as an alias of it
 * (customer_aliases, migration 010). Every path that turns a Stripe customer id
 * into a row must go through here.
 *
 * Never match on email: Stripe does not verify the address typed at checkout, so
 * that would hand a stranger the account of whoever owns it.
 */

/**
 * @param db        D1 binding
 * @param stripeId  the cus_… id Stripe sent
 * @param ownerId   the signed-in account from the session's metadata.accountId, which
 *                  only /api/checkout sets, after verifying the buyer's JWT
 * @returns the stripe_customer_id of the row to use (stripeId itself if no alias)
 */
export async function canonicalCustomerId(db, stripeId, ownerId = null) {
  if (!stripeId) return stripeId;

  const alias = await db.prepare(
    "SELECT customer_id FROM customer_aliases WHERE alias_id = ?"
  ).bind(stripeId).first();
  if (alias?.customer_id) return alias.customer_id;
  if (!ownerId || ownerId === stripeId) return stripeId;

  const owner = await db.prepare(
    "SELECT stripe_customer_id FROM customers WHERE stripe_customer_id = ?"
  ).bind(ownerId).first();
  if (!owner) return stripeId;

  await db.prepare(
    "INSERT OR IGNORE INTO customer_aliases (alias_id, customer_id) VALUES (?, ?)"
  ).bind(stripeId, ownerId).run();
  return ownerId;
}

/**
 * The email to store on `customerId`'s row, or null when another row already has it
 * (emails are unique, migration 011). Null keeps the purchase working; support finds
 * that row by its Stripe customer id.
 */
export async function emailIfFree(db, customerId, email) {
  if (!email) return null;
  const taken = await db.prepare(
    "SELECT stripe_customer_id FROM customers WHERE lower(email) = lower(?) AND stripe_customer_id <> ?"
  ).bind(email, customerId).first();
  return taken ? null : email;
}

/**
 * SQL that is true when the purchase row aliased `buy` was not refunded. A refund row
 * names the checkout session it refunds. Rows written before 2026-12-28 hold a Stripe
 * event id instead; those end every purchase made before them.
 */
export const notRefunded = (revokeType) => `NOT EXISTS (
  SELECT 1 FROM credit_transactions AS r
  WHERE r.customer_id = buy.customer_id AND r.type = '${revokeType}' AND r.amount = 0
    AND (r.stripe_session_id = buy.stripe_session_id
      OR (r.id > buy.id AND COALESCE(r.stripe_session_id, '') NOT LIKE 'cs_%'))
)`;
