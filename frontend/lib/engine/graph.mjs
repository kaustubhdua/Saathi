// Cross-department dependency engine: goal + known facts -> ordered, sourced plan.
import { CLAIMS, GATES, GOALS, NODES, SOURCE_CONFLICTS } from "./knowledge.mjs";

const FIELD_NODE = { dob: "ppp_age", income: "ppp_income", bank: "ppp_bank", caste: "ppp_caste" };

export function targetNode(goal, field) {
  const target = GOALS[goal]?.target ?? null;
  return target === "ppp_field" ? FIELD_NODE[field] ?? "ppp_other" : target;
}

/** Depth-first topological order. Throws on a cycle or a dangling edge, so a bad rule pack cannot ship. */
export function topoOrder(target, nodes = NODES) {
  const order = [];
  const state = new Map();
  const visit = (id, path) => {
    if (!nodes[id]) throw new Error(`unknown_node:${id}`);
    if (state.get(id) === "done") return;
    if (state.get(id) === "open") throw new Error(`dependency_cycle:${[...path, id].join(">")}`);
    state.set(id, "open");
    for (const edge of nodes[id].requires) visit(edge.node, [...path, id]);
    state.set(id, "done");
    order.push(id);
  };
  visit(target, []);
  return order;
}

const factValue = (facts, key) => facts[key]?.value ?? "unknown";

/**
 * Step states:
 *   done     the twin says this is satisfied
 *   now      known to be missing, and everything before it is satisfied
 *   check    not known yet: finding out is the action
 *   waiting  submitted, no result yet
 *   blocked  something earlier must be finished first
 */
export function buildPlan({ goal, field = null, facts = {}, actions = {} }) {
  const target = targetNode(goal, field);
  if (!target) return { goal, target: null, steps: [], gates: [], stop: null, nextStep: null, conflicts: [] };

  const gates = (GATES[goal] ?? []).map((g) => ({ ...g, value: factValue(facts, g.fact) }));
  const stop = gates.find((g) => g.value === "no") ?? null;

  // A satisfied node makes its own prerequisites irrelevant.
  const needed = new Set();
  const collect = (id) => {
    if (needed.has(id)) return;
    needed.add(id);
    if (factValue(facts, NODES[id].fact) !== "yes") NODES[id].requires.forEach((e) => collect(e.node));
  };
  collect(target);

  const status = new Map();
  const steps = topoOrder(target).filter((id) => needed.has(id)).map((id) => {
    const node = NODES[id];
    const known = factValue(facts, node.fact);
    const blockedBy = node.requires.filter((e) => needed.has(e.node) && status.get(e.node) !== "done").map((e) => e.node);
    const action = actions[id];
    let state;
    if (known === "yes") state = "done";
    else if (action && ["claimed", "evidenced", "official_seen"].includes(action.level)) state = "waiting";
    else if (blockedBy.length) state = "blocked";
    else if (known === "unknown" && node.check) state = "check";
    else state = "now";
    status.set(id, state);
    return {
      id, state, blockedBy, kind: node.kind, dept: node.dept, submits: Boolean(node.submits),
      title: state === "check" ? node.check : node.title,
      claims: [...new Set([...node.requires.map((e) => e.claim), ...node.steps])],
      steps: node.steps,
    };
  });

  // What is known to be missing comes before what is merely not known yet.
  const rank = { now: 1, check: 2, waiting: 3 };
  const order = (s) => (s.state === "now" && factValue(facts, NODES[s.id].fact) === "no" ? 0 : rank[s.state]);
  const nextStep = stop ? null : steps.filter((s) => s.state in rank).sort((a, b) => order(a) - order(b))[0]?.id ?? null;
  return { goal, target, steps, gates, stop, nextStep, conflicts: SOURCE_CONFLICTS.filter((x) => x.goals.includes(goal)) };
}

/** Structural audit used by tests and by the hallucination benchmark. */
export function auditPack(nodes = NODES, claims = CLAIMS) {
  const problems = [];
  for (const [id, node] of Object.entries(nodes)) {
    for (const e of node.requires) {
      if (!nodes[e.node]) problems.push(`${id}: edge to missing node ${e.node}`);
      if (!claims[e.claim]) problems.push(`${id}: edge ${e.node} has no source`);
    }
    if (!node.steps.length) problems.push(`${id}: no instruction`);
    node.steps.filter((s) => !claims[s]).forEach((s) => problems.push(`${id}: step ${s} has no source`));
    try { topoOrder(id, nodes); } catch (e) { problems.push(e.message); }
  }
  return problems;
}

/** Only deadlines that an official source states. Everything else returns null and is shown as unknown. */
export function deadlineFor(nodeId, startedHlc) {
  if (nodeId !== "oa_consent") return null;
  const d = new Date(Number(startedHlc.split("-")[0]) + 5.5 * 3600000); // the rule runs on Indian dates
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 7));
  return { date: next.toISOString().slice(0, 10), claim: "oa_pension_id" };
}
