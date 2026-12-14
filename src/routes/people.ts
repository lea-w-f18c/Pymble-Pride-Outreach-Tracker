import { Hono } from "hono";
import { isUniqueViolation } from "../db/client";
import { deleteHelpedTeam } from "../db/helpedTeams";
import { createStudent, deleteStudent } from "../db/students";
import { createTeam, deleteTeam } from "../db/teams";
import type { AppEnv } from "../env";
import { conflict } from "../errors";
import { idParam, parseBody } from "../lib/validate";
import { requireRole } from "../middleware/auth";
import { addHelpedTeam, editHelpedTeam } from "../services/helpedTeams";
import {
  createHelpedTeamBody,
  studentBody,
  teamBody,
  updateHelpedTeamBody,
} from "../shared/schemas";

const mentor = requireRole("mentor");

/** Runs a create and turns "already exists" into a friendly 409. */
async function creating<T>(create: () => Promise<T>, message: string): Promise<T> {
  try {
    return await create();
  } catch (error) {
    if (isUniqueViolation(error)) return conflict(message);
    throw error;
  }
}

/** Students, our teams and the teams we have helped. All mentor-only. */
export const peopleRoutes = new Hono<AppEnv>()
  .post("/students", mentor, async (c) => {
    const { name } = await parseBody(c, studentBody);
    const id = await creating(
      () => createStudent(c.env.DB, name),
      "That student is already listed",
    );
    return c.json({ id }, 201);
  })
  .delete("/students/:id", mentor, async (c) => {
    await deleteStudent(c.env.DB, idParam(c));
    return c.json({ ok: true });
  })

  .post("/teams", mentor, async (c) => {
    const input = await parseBody(c, teamBody);
    const id = await creating(() => createTeam(c.env.DB, input), "That team is already listed");
    return c.json({ id }, 201);
  })
  .delete("/teams/:id", mentor, async (c) => {
    await deleteTeam(c.env.DB, idParam(c));
    return c.json({ ok: true });
  })

  .post("/helped-teams", mentor, async (c) => {
    const input = await parseBody(c, createHelpedTeamBody);
    return c.json(await addHelpedTeam(c.env, input), 201);
  })
  .patch("/helped-teams/:id", mentor, async (c) => {
    const input = await parseBody(c, updateHelpedTeamBody);
    await editHelpedTeam(c.env, idParam(c), input);
    return c.json({ ok: true });
  })
  .delete("/helped-teams/:id", mentor, async (c) => {
    await deleteHelpedTeam(c.env.DB, idParam(c));
    return c.json({ ok: true });
  });
