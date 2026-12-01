
export const WF_SEGMENTS = [
  { key: "time",   cg: "time",   span: 1, label: "Timeline",                     view: null,     cls: "" },
  { key: "spend",  cg: "spend",  span: 2, label: "Spending",                     view: "flows",  cls: "wf-grp-s" },
  { key: "income", cg: "income", span: 2, label: "Income — offsets spend first", view: "flows",  cls: "wf-grp-i" },
  { key: "draw",   cg: "draw",   span: 9, label: "Withdrawals — in draw order",  view: "flows",  cls: "wf-grp-d" },
  { key: "conv",   cg: "conv",   span: 1, label: "Roth",                         view: "flows",  cls: "wf-grp-d" },
  { key: "b1",     cg: "bal",    span: 1, label: "Bucket 1",                     view: "bal",    cls: "wf-grp-b" },
  { key: "tax",    cg: "tax",    span: 4, label: "Taxes",                        view: "tax",    cls: "wf-grp-t" },
  { key: "risk",   cg: "risk",   span: 2, label: "Risk checks",                  view: "tax",    cls: "wf-grp-t" },
  { key: "total",  cg: "bal",    span: 1, label: "Total",                        view: "bal",    cls: "wf-grp-b" },
];
