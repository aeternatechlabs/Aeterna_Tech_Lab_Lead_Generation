import { OpportunitySettings } from "../models/OpportunitySettings";

export const DEFAULT_CAPABILITY_PROFILE = {
  key: "aeterna_capabilities",
  companyName: "Aeterna Tech Labs",
  capabilities: [
    { name: "Frontend development", technologies: ["React", "JavaScript", "TypeScript", "HTML", "CSS"], keywords: ["responsive website", "frontend", "web interface"] },
    { name: "Backend development", technologies: ["Node.js", "Express.js", "REST API"], keywords: ["backend", "API development", "server-side"] },
    { name: "Database", technologies: ["MongoDB", "SQL"], keywords: ["database design", "data modelling"] },
    { name: "AI and automation", technologies: ["Generative AI", "LLM", "AI integration"], keywords: ["chatbot", "workflow automation", "AI agent"] },
    { name: "Application engineering", technologies: ["Flutter", "JWT", "Firebase"], keywords: ["mobile application", "authentication", "full-stack"] },
  ],
  preferredCategories: ["web development", "software development", "AI integration", "automation", "mobile app", "API integration", "dashboard"],
  preferredProjectTypes: ["fixed", "hourly"], minimumBudget: 0, targetBudget: 0, maximumTeamSize: 10,
  scopeKeywords: ["web application", "dashboard", "api", "automation", "integration", "mobile app", "ai", "chatbot", "portal", "CRM"],
  excludedKeywords: [],
};

export async function getOrCreateOpportunitySettings() {
  return OpportunitySettings.findOneAndUpdate({ key: DEFAULT_CAPABILITY_PROFILE.key }, { $setOnInsert: DEFAULT_CAPABILITY_PROFILE }, { upsert: true, new: true, setDefaultsOnInsert: true });
}