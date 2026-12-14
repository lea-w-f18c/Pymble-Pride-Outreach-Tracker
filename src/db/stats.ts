import { round2 } from "../lib/numbers";
import type { Stats, TeamRanking, Totals } from "../shared/types";
import { all, first } from "./client";

type TeamRow = Omit<TeamRanking, "rank">;

/**
 * Teams with identical figures share a rank, and the next distinct team skips ahead
 * (1, 1, 3), the usual competition ranking.
 */
function rankTeams(teams: TeamRow[]): TeamRanking[] {
  let rank = 0;
  let previous = "";
  return teams.map((team, index) => {
    const hours = round2(team.hours);
    const signature = [hours, team.activities, team.people_reached, team.teams_helped].join("|");
    if (signature !== previous) {
      rank = index + 1;
      previous = signature;
    }
    return { ...team, hours, rank };
  });
}

const roundHours = <T extends { hours: number }>(rows: T[]): T[] =>
  rows.map((r) => ({ ...r, hours: round2(r.hours) }));

export async function loadStats(db: D1Database): Promise<Stats> {
  const [totals, teams, byMonth, byType, topStudents] = await Promise.all([
    first<Totals>(
      db,
      `SELECT
         (SELECT COUNT(*) FROM activities WHERE status = 'approved') AS activities,
         (SELECT COALESCE(SUM(minutes), 0) FROM v_entry_hours) / 60.0 AS hours,
         (SELECT COALESCE(SUM(people_reached), 0) FROM activities WHERE status = 'approved') AS people_reached,
         (SELECT COALESCE(SUM(other_teams_helped), 0) FROM activities WHERE status = 'approved') AS teams_helped,
         (SELECT COUNT(*) FROM students WHERE active = 1) AS students,
         (SELECT COUNT(*) FROM activities WHERE status = 'pending') AS pending_activities,
         (SELECT COUNT(*) FROM hour_entries WHERE status = 'pending') AS pending_hours`,
    ),
    all<TeamRow>(
      db,
      "SELECT * FROM v_team_stats ORDER BY hours DESC, activities DESC, people_reached DESC, teams_helped DESC",
    ),
    all<Stats["by_month"][number]>(db, "SELECT * FROM v_hours_by_month ORDER BY month"),
    all<Stats["by_type"][number]>(db, "SELECT * FROM v_hours_by_type ORDER BY hours DESC"),
    all<Stats["top_students"][number]>(
      db,
      "SELECT * FROM v_hours_by_student ORDER BY hours DESC LIMIT 20",
    ),
  ]);

  if (!totals) throw new Error("Totals query returned no row");
  return {
    totals: { ...totals, hours: round2(totals.hours) },
    team_ranking: rankTeams(teams),
    by_month: roundHours(byMonth),
    by_type: roundHours(byType),
    top_students: roundHours(topStudents),
  };
}
