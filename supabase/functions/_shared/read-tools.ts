import type { McpServer } from "npm:@modelcontextprotocol/server@^2.0.0";
import { z } from "npm:zod@^4.3.6";
import { CONTENT } from "./content.ts";

const PLACEHOLDER_TEXT =
  /\[(add|describe|insert|replace|your)\b|^\[.*\]$/i;
const PLACEHOLDER_URL = /^(#|)$/;

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || PLACEHOLDER_TEXT.test(trimmed)) return null;
  return trimmed;
}

function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || PLACEHOLDER_URL.test(trimmed)) return null;
  if (/example\.(com|org|net)/i.test(trimmed)) return null;
  return trimmed;
}

function publicEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || /example\.(com|org|net)$/i.test(trimmed)) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

function text(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof value === "string" ? value : JSON.stringify(value, null, 2),
      },
    ],
  };
}

type Project = (typeof CONTENT.work.projects)[number];

function projectId(index: number): string {
  return `project-${index + 1}`;
}

function projectSummary(project: Project, index: number) {
  return {
    id: projectId(index),
    title: project.t,
    tag: project.tag,
    summary: project.s,
    year: project.year,
    tools: project.tools,
    team: project.team,
    link: cleanUrl(project.link),
  };
}

function projectDetail(project: Project, index: number) {
  return {
    ...projectSummary(project, index),
    context: cleanText(project.ctx),
    problem: cleanText(project.problem),
    process: cleanText(project.process),
    role: cleanText(project.role),
    outcome: cleanText(project.outcome),
  };
}

function allSearchEntries() {
  const entries: Array<{ type: string; title: string; text: string }> = [];

  for (const [index, project] of CONTENT.work.projects.entries()) {
    entries.push({
      type: "project",
      title: project.t,
      text: [
        project.tag,
        project.s,
        project.ctx,
        project.problem,
        project.process,
        project.role,
        project.outcome,
        project.team,
        ...project.tools,
      ]
        .filter((value) => typeof value === "string" && cleanText(value))
        .join(" "),
    });
    void index;
  }

  for (const chapter of CONTENT.about.chapters) {
    entries.push({
      type: "about",
      title: chapter.h,
      text: chapter.p,
    });
  }

  for (const item of CONTENT.skills.items) {
    entries.push({
      type: "skill",
      title: item.n,
      text: `${item.n} — self-rated ${item.v}/100`,
    });
  }

  for (const credential of CONTENT.proof.creds) {
    if (cleanText(credential)) {
      entries.push({
        type: "proof",
        title: "Credential",
        text: credential,
      });
    }
  }

  for (const quote of CONTENT.proof.quotes) {
    if (cleanText(quote)) {
      entries.push({ type: "proof", title: "Quote", text: quote });
    }
  }

  for (const fact of CONTENT.facts) {
    entries.push({ type: "fact", title: "Fact", text: fact });
  }

  entries.push({
    type: "profile",
    title: CONTENT.site.title,
    text: [CONTENT.hero.lines.join(" "), CONTENT.hero.lede1, CONTENT.hero.lede2]
      .filter(Boolean)
      .join(" "),
  });

  return entries;
}

export const SERVER_INSTRUCTIONS = [
  "Read-only portfolio data for Meron, a technical project manager in Addis Ababa.",
  "Use list_projects then get_project for the full case study.",
  "Some fields are still placeholders in the source content; null means the value is not published.",
  "Use get_contact for the public contact route. Do not invent an email address.",
].join(" ");

export function registerReadTools(server: McpServer): void {
  server.registerTool(
    "get_profile",
    {
      title: "Get profile",
      description:
        "Return Meron's headline, hero copy, about chapters, location zones and footer.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () =>
      text({
        name: CONTENT.site.name,
        title: CONTENT.site.title,
        footer: CONTENT.site.footer,
        hero: {
          lines: CONTENT.hero.lines,
          lede: [CONTENT.hero.lede1, CONTENT.hero.lede2]
            .filter(Boolean)
            .join(" "),
          zones: CONTENT.hero.zones,
        },
        about: {
          title: CONTENT.about.title,
          caption: CONTENT.about.caption,
          chapters: CONTENT.about.chapters.map((chapter) => ({
            heading: chapter.h,
            body: cleanText(chapter.p),
          })),
        },
        worldIntro: cleanText(CONTENT.world.intro.text),
      }),
  );

  server.registerTool(
    "list_projects",
    {
      title: "List projects",
      description:
        "List portfolio projects with a short summary. Use get_project for the full case study.",
      inputSchema: z.object({
        tag: z
          .string()
          .max(80)
          .optional()
          .describe("Optional case-insensitive tag filter, e.g. 'Product'."),
        limit: z.number().int().min(1).max(20).default(20),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ tag, limit }) => {
      const needle = tag?.trim().toLowerCase();
      const projects = CONTENT.work.projects
        .map((project, index) => ({ project, index }))
        .filter(({ project }) =>
          needle
            ? `${project.tag} ${project.t}`.toLowerCase().includes(needle)
            : true,
        )
        .slice(0, limit)
        .map(({ project, index }) => projectSummary(project, index));
      return text({ count: projects.length, projects });
    },
  );

  server.registerTool(
    "get_project",
    {
      title: "Get project",
      description:
        "Return one full project case study by id (project-1) or title.",
      inputSchema: z.object({
        id: z
          .string()
          .min(1)
          .max(120)
          .describe("Project id such as 'project-1', or the project title."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const needle = id.trim().toLowerCase();
      const numeric = /^project-(\d+)$/.exec(needle);
      let index = numeric ? Number(numeric[1]) - 1 : -1;

      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= CONTENT.work.projects.length
      ) {
        index = CONTENT.work.projects.findIndex(
          (project) => project.t.toLowerCase() === needle,
        );
      }

      if (index < 0) {
        return text({
          found: false,
          message: `No project matched "${id}".`,
          available: CONTENT.work.projects.map((project, projectIndex) => ({
            id: projectId(projectIndex),
            title: project.t,
          })),
        });
      }

      return text({
        found: true,
        project: projectDetail(CONTENT.work.projects[index], index),
      });
    },
  );

  server.registerTool(
    "list_skills",
    {
      title: "List skills",
      description:
        "List Meron's self-rated skills and the note attached to the ratings.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () =>
      text({
        title: CONTENT.skills.title,
        note: cleanText(CONTENT.skills.note),
        skills: CONTENT.skills.items.map((item) => ({
          name: item.n,
          level: item.v,
          scale: "self-rated out of 100",
        })),
      }),
  );

  server.registerTool(
    "get_proof",
    {
      title: "Get proof",
      description:
        "Return credentials, resume link (if published) and colleague quotes.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () =>
      text({
        title: CONTENT.proof.title,
        credentials: CONTENT.proof.creds
          .map(cleanText)
          .filter((value): value is string => Boolean(value)),
        resume: cleanUrl(CONTENT.proof.resumeUrl),
        quotes: CONTENT.proof.quotes
          .map(cleanText)
          .filter((value): value is string => Boolean(value)),
      }),
  );

  server.registerTool(
    "get_facts",
    {
      title: "Get facts",
      description: "Return the short personal facts used by the 3D world.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => text({ facts: CONTENT.facts }),
  );

  server.registerTool(
    "get_contact",
    {
      title: "Get contact",
      description:
        "Return the public contact route. The email is null when the source still has a placeholder.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () =>
      text({
        email: publicEmail(CONTENT.contact.email),
        links: CONTENT.contact.links.flatMap((link) => {
          const url = cleanUrl(link.url);
          return url ? [{ label: link.label, url }] : [];
        }),
        note: cleanText(CONTENT.contact.text),
        contactForm:
          "A contact form is available on the portfolio site and saves messages before sending email.",
      }),
  );

  server.registerTool(
    "search_portfolio",
    {
      title: "Search portfolio",
      description:
        "Search projects, about chapters, skills, proof, facts and the hero copy.",
      inputSchema: z.object({
        query: z.string().min(1).max(120),
        limit: z.number().int().min(1).max(20).default(8),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ query, limit }) => {
      const needle = query.trim().toLowerCase();
      const terms = needle.split(/\s+/).filter(Boolean);
      const scored = allSearchEntries()
        .map((entry) => {
          const haystack = `${entry.title} ${entry.text}`.toLowerCase();
          let score = 0;
          for (const term of terms) {
            if (!haystack.includes(term)) continue;
            score += 1;
            if (entry.title.toLowerCase().includes(term)) score += 2;
          }
          return { entry, score };
        })
        .filter(({ score }) => score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ entry, score }) => ({
          type: entry.type,
          title: entry.title,
          snippet: entry.text.slice(0, 280),
          score,
        }));

      return text({ query, count: scored.length, results: scored });
    },
  );
}
