import { OpportunitySettings } from "../models/OpportunitySettings";

type OpportunityInput = { title: string; description: string; category: string; technologies?: string[]; requiredSkills?: string[]; scope?: string; postedAt?: Date | string; budget?: { min?: number; max?: number } };
type Factor = { factor: string; points: number; maxPoints: number; reason: string };
const words = (value: string) => value.toLowerCase().split(/[^a-z0-9+#.]+/).filter(Boolean);
const overlap = (needles: string[], haystack: string[]) => needles.filter((item) => haystack.includes(item));

export async function scoreOpportunity(input: OpportunityInput) {
  const settings = await OpportunitySettings.findOne({ key: "aeterna_capabilities" }).lean();
  const text = [input.title, input.description, input.category, input.scope || "", ...(input.technologies || []), ...(input.requiredSkills || [])].join(" ").toLowerCase();
  const capabilityTerms: string[] = (settings?.capabilities || []).flatMap((cap: { technologies?: string[]; keywords?: string[] }) => [...(cap.technologies || []), ...(cap.keywords || [])]).map((v: string) => v.toLowerCase());
  const uniqueTerms = [...new Set<string>(capabilityTerms)];
  const matched = uniqueTerms.filter((term) => term.length > 1 && text.includes(term));
  const technologyPoints = uniqueTerms.length ? Math.round(Math.min(30, (matched.length / Math.min(uniqueTerms.length, 8)) * 30)) : 0;
  const preferred: string[] = (settings?.preferredCategories || []).map((v: string) => v.toLowerCase());
  const categoryMatch = preferred.length ? preferred.some((v) => input.category.toLowerCase().includes(v) || v.includes(input.category.toLowerCase())) : /software|web|mobile|ai|automation|development|technology|it/.test(input.category.toLowerCase());
  const categoryPoints = categoryMatch ? 25 : /digital|design|data|cloud|api/.test(text) ? 12 : 0;
  const scopeTerms: string[] = (settings?.scopeKeywords || ["web application", "dashboard", "api", "automation", "integration", "mobile app", "ai", "chatbot"]).map((v: string) => v.toLowerCase());
  const scopeHits = scopeTerms.filter((term) => text.includes(term));
  const scopePoints = Math.min(20, scopeHits.length * 5);
  const minBudget = settings?.minimumBudget || 0;
  const budgetKnown = typeof input.budget?.min === "number" || typeof input.budget?.max === "number";
  const budgetMax = input.budget?.max ?? input.budget?.min;
  const hasBudgetThreshold = minBudget > 0;
  const budgetPoints = !budgetKnown ? 7 : !hasBudgetThreshold ? 8 : (budgetMax || 0) >= minBudget ? 15 : 3;
  const clarityPoints = Math.min(8, (input.description.trim().length >= 300 ? 4 : input.description.trim().length >= 100 ? 3 : 1) + (input.technologies?.length || input.requiredSkills?.length ? 2 : 0) + (input.title.trim().length >= 12 ? 2 : 0));
  const postedAt = input.postedAt ? new Date(input.postedAt) : undefined;
  const ageDays = postedAt && !Number.isNaN(postedAt.getTime()) ? Math.max(0, (Date.now() - postedAt.getTime()) / 86400000) : undefined;
  const recencyPoints = ageDays === undefined ? 0 : ageDays <= 7 ? 2 : ageDays <= 30 ? 1 : 0;
  const clarityAndRecencyPoints = clarityPoints + recencyPoints;
  const factors: Factor[] = [
    { factor: "Technology match", points: technologyPoints, maxPoints: 30, reason: matched.length ? `Matched: ${matched.slice(0, 8).join(", ")}` : "No direct Aeterna capability keywords matched" },
    { factor: "Category match", points: categoryPoints, maxPoints: 25, reason: categoryMatch ? "Matches a preferred technology category" : "Partial or weak category alignment" },
    { factor: "Scope suitability", points: scopePoints, maxPoints: 20, reason: scopeHits.length ? `Relevant scope: ${scopeHits.slice(0, 5).join(", ")}` : "Few recognizable software delivery signals" },
    { factor: "Budget suitability", points: budgetPoints, maxPoints: 15, reason: !budgetKnown ? "Budget not supplied; neutral provisional score" : !hasBudgetThreshold ? "No minimum budget configured; neutral provisional score" : budgetPoints === 15 ? "Budget range reaches the configured minimum" : "Maximum stated budget is below the configured minimum" },
    { factor: "Clarity and recency", points: clarityAndRecencyPoints, maxPoints: 10, reason: ageDays === undefined ? "Description and skill clarity; posting date unknown, so no recency points assumed" : `Description and skill clarity; posted ${Math.floor(ageDays)} day(s) ago` },
  ];
  return { relevanceScore: factors.reduce((sum, factor) => sum + factor.points, 0), scoreBreakdown: factors, matchedTechnologies: matched };
}

export function normalizeOpportunityKey(input: { title: string; sourceUrl?: string; clientName?: string }) {
  const normalizeUrl = (value: string) => { try { const url = new URL(value); url.hash = ""; url.search = ""; return url.toString().replace(/\/$/, "").toLowerCase(); } catch { return value.trim().toLowerCase(); } };
  const identity = input.sourceUrl ? normalizeUrl(input.sourceUrl) : `${input.title}|${input.clientName || ""}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return identity.slice(0, 240);
}