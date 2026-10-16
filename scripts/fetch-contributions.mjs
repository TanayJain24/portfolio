// Snapshot of the GitHub contribution calendar → src/content/contributions.json.
// Run `npm run contributions` (needs `gh auth login`). Most repos are private,
// so this goes through the authenticated GraphQL API and keeps ONLY dates,
// counts and totals — no repo names, no commit messages, nothing else.
// The site renders from the committed JSON, so no token is needed to deploy.

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../src/content/contributions.json", import.meta.url));

function graphql(query) {
  const raw = execFileSync("gh", ["api", "graphql", "-f", `query=${query}`], { encoding: "utf8" });
  const json = JSON.parse(raw);
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.viewer;
}

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

const viewer = graphql(`{
  viewer {
    login
    contributionsCollection {
      contributionYears
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`);

const cc = viewer.contributionsCollection;

// One aliased query for every year since the account was created.
const years = [...cc.contributionYears].sort((a, b) => a - b);
const perYear = graphql(`{
  viewer {
    ${years
      .map(
        (y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") {
          contributionCalendar { totalContributions }
        }`,
      )
      .join("\n")}
  }
}`);

// Flatten weeks to [date, count, level] tuples — compact and all we need.
const weeks = cc.contributionCalendar.weeks.map((w) =>
  w.contributionDays.map((d) => [d.date, d.contributionCount, LEVELS[d.contributionLevel] ?? 0]),
);

const snapshot = {
  updated: new Date().toISOString().slice(0, 10),
  login: viewer.login,
  total: cc.contributionCalendar.totalContributions,
  restricted: cc.restrictedContributionsCount,
  years: years.map((y) => ({ year: y, total: perYear[`y${y}`].contributionCalendar.totalContributions })),
  weeks,
};

writeFileSync(OUT, JSON.stringify(snapshot) + "\n");
console.log(
  `contributions: ${snapshot.total} in the last year · ${snapshot.years.map((y) => `${y.year}: ${y.total}`).join(", ")}`,
);
