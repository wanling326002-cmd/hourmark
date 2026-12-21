// A small in-memory stand-in for the Wix APIs the admin server uses (members and data tables).
export const DAY = 86400000;
export const NOW = Date.UTC(2026, 10, 29, 12);

export function fakeWix() {
  const members = new Map();
  const tokens = new Map(); // token -> memberId
  const tables = { HourmarkAdmins: [], HourmarkAdminCodes: [], HourmarkAnnouncements: [], HourmarkPreviews: [], HourmarkSettings: [], TrackedSessions: [], HourmarkPageviews: [], HourmarkErrors: [] };
  const calls = [];
  let n = 0;
  const addMember = (id, nickname, email, createdDaysAgo = 1) => { members.set(id, { id, loginEmail: email, status: "APPROVED", profile: { nickname }, createdDate: new Date(NOW - createdDaysAgo * DAY).toISOString() }); tokens.set("tok-" + id, id); };
  const val = (v) => (v && typeof v === "object" && "$date" in v ? new Date(v.$date).getTime() : v);
  const match = (item, f) => Object.entries(f || {}).every(([k, cond]) => {
    if (k === "$and") return cond.every((c) => match(item, c));
    if (k === "$or") return cond.some((c) => match(item, c));
    const v = val(item[k]);
    if (cond && typeof cond === "object" && !("$date" in cond)) {
      return Object.entries(cond).every(([op, x]) => { x = val(x); return op === "$gte" ? v >= x : op === "$lt" ? v < x : op === "$eq" ? v === x : op === "$contains" ? String(v).includes(x) : false; });
    }
    return v === val(cond);
  });
  const res = (status, data) => ({ ok: status < 300, status, text: async () => JSON.stringify(data), json: async () => data });
  const wixFetch = async (url, init = {}) => {
    const u = new URL(url), body = init.body ? JSON.parse(init.body) : {};
    calls.push([init.method, u.pathname]);
    if (u.pathname === "/members/v1/members/query") return res(200, { members: [...members.values()].slice(body.query.paging.offset, body.query.paging.offset + body.query.paging.limit) });
    let m = u.pathname.match(/^\/members\/v1\/members\/([^/]+)$/);
    if (m && init.method === "GET") return members.has(m[1]) ? res(200, { member: members.get(m[1]) }) : res(404, { message: "not found" });
    m = u.pathname.match(/^\/members\/v1\/members\/([^/]+)\/(block|approve)$/);
    if (m) { const x = members.get(m[1]); x.status = m[2] === "block" ? "BLOCKED" : "APPROVED"; return res(200, { member: x }); }
    if (u.pathname === "/wix-data/v2/items/query") {
      const all = tables[body.dataCollectionId].filter((it) => match(it, body.query.filter));
      const { limit, offset } = body.query.paging;
      return res(200, { dataItems: all.slice(offset, offset + limit).map((d) => ({ id: d._id, data: d })) });
    }
    if (u.pathname === "/wix-data/v2/items" && init.method === "POST") {
      const d = { _id: "it" + ++n, _createdDate: { $date: new Date(NOW + n).toISOString() }, ...body.dataItem.data };
      tables[body.dataCollectionId].push(d);
      return res(200, { dataItem: { id: d._id, data: d } });
    }
    if (u.pathname === "/wix-data/v2/bulk/items/remove" && init.method === "POST") {
      const gone = new Set(body.dataItemIds);
      tables[body.dataCollectionId] = tables[body.dataCollectionId].filter((x) => !gone.has(x._id));
      return res(200, { results: body.dataItemIds.map((id) => ({ itemMetadata: { id, success: true } })) });
    }
    m = u.pathname.match(/^\/wix-data\/v2\/items\/([^/]+)$/);
    if (m && init.method === "PATCH") {
      const d = tables[body.dataCollectionId].find((x) => x._id === m[1]);
      for (const f of body.patch.fieldModifications) d[f.fieldPath] = f.setFieldOptions.value;
      return res(200, { dataItem: { id: d._id, data: d } });
    }
    if (m && init.method === "DELETE") {
      const col = u.searchParams.get("dataCollectionId");
      tables[col] = tables[col].filter((x) => x._id !== m[1]);
      return res(200, {});
    }
    return res(404, { message: "unknown " + u.pathname });
  };
  const userFetch = async (url, init = {}) => {
    const id = tokens.get(init.headers.Authorization);
    return id ? res(200, { member: members.get(id) }) : res(401, { message: "bad token" });
  };
  return { members, tables, calls, addMember, wixFetch, userFetch };
}

