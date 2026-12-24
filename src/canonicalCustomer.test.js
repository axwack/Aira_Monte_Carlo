import { canonicalCustomerId } from "../functions/_shared/customers.js";

// Minimal D1 stand-in: customers and aliases as arrays, matched by SQL text.
function fakeDb({ customers = [], aliases = [] } = {}) {
  return {
    customers, aliases,
    prepare(sql) {
      return {
        bind: (...a) => ({
          first: async () => {
            if (sql.includes("FROM customer_aliases")) return aliases.find(x => x.alias_id === a[0]) || null;
            if (sql.includes("WHERE stripe_customer_id")) return customers.find(c => c.stripe_customer_id === a[0]) || null;
            return null;
          },
          run: async () => { if (sql.includes("INSERT OR IGNORE INTO customer_aliases") && !aliases.find(x => x.alias_id === a[0])) aliases.push({ alias_id: a[0], customer_id: a[1] }); },
        }),
      };
    },
  };
}

describe("canonicalCustomerId — a signed-in buyer keeps one row", () => {
  const first = { stripe_customer_id: "cus_A", email: "Me@Example.com" };

  test("a new Stripe id bought while signed in aliases to that account", async () => {
    const db = fakeDb({ customers: [first] });
    expect(await canonicalCustomerId(db, "cus_B", "cus_A")).toBe("cus_A");
    expect(db.aliases).toEqual([{ alias_id: "cus_B", customer_id: "cus_A" }]);
  });

  test("the alias keeps resolving later (refunds, disputes)", async () => {
    const db = fakeDb({ customers: [first], aliases: [{ alias_id: "cus_B", customer_id: "cus_A" }] });
    expect(await canonicalCustomerId(db, "cus_B")).toBe("cus_A");
  });

  test("no proof of an account means a separate account", async () => {
    const db = fakeDb({ customers: [first] });
    expect(await canonicalCustomerId(db, "cus_A")).toBe("cus_A");
    expect(await canonicalCustomerId(db, "cus_C")).toBe("cus_C");
    expect(await canonicalCustomerId(db, "cus_D", "cus_GONE")).toBe("cus_D");
    expect(db.aliases).toEqual([]);
  });
});
