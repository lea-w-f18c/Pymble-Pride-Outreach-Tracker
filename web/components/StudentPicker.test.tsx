import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { afterEach, describe, expect, it } from "vitest";
import { StudentPicker, matchStudents } from "./StudentPicker";

const ROSTER = [
  { id: 1, name: "Ada Lovelace" },
  { id: 2, name: "Alan Turing" },
  { id: 3, name: "Grace Hopper" },
  { id: 4, name: "Margaret Hamilton" },
];

afterEach(cleanup);

describe("matchStudents", () => {
  it("matches the start of any word, ignoring case, before matching inside a word", () => {
    expect(matchStudents(ROSTER, "ada").map((s) => s.id)).toEqual([1]);
    expect(matchStudents(ROSTER, "HOP").map((s) => s.id)).toEqual([3]);
    expect(matchStudents(ROSTER, "ma").map((s) => s.id)).toEqual([4]);
    expect(matchStudents(ROSTER, "al").map((s) => s.id)).toEqual([2]);
  });

  it("offers a few names for an empty box and none for a stranger", () => {
    expect(matchStudents(ROSTER, "  ")).toHaveLength(4);
    expect(matchStudents(ROSTER, "zzz")).toEqual([]);
  });
});

function Harness({ onPick }: { onPick: (id: number | null) => void }) {
  const [value, setValue] = useState<number | null>(null);
  return (
    <StudentPicker
      label="Your name"
      students={ROSTER}
      value={value}
      onChange={(id) => {
        setValue(id);
        onPick(id);
      }}
    />
  );
}

describe("StudentPicker", () => {
  it("suggests names as you type and picks one when it is clicked", () => {
    const picks: (number | null)[] = [];
    render(<Harness onPick={(id) => picks.push(id)} />);
    const box = screen.getByLabelText<HTMLInputElement>("Your name");

    fireEvent.input(box, { target: { value: "gra" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Grace Hopper"]);
    fireEvent.mouseDown(screen.getByRole("option", { name: "Grace Hopper" }));

    expect(picks.at(-1)).toBe(3);
    expect(box.value).toBe("Grace Hopper");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("can be driven from the keyboard", () => {
    const picks: (number | null)[] = [];
    render(<Harness onPick={(id) => picks.push(id)} />);
    const box = screen.getByLabelText("Your name");
    fireEvent.input(box, { target: { value: "al" } });
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(picks.at(-1)).toBe(2);
  });

  it("clears the choice as soon as the text is edited, so a typed name never counts", () => {
    const picks: (number | null)[] = [];
    render(<Harness onPick={(id) => picks.push(id)} />);
    const box = screen.getByLabelText("Your name");
    fireEvent.input(box, { target: { value: "ada" } });
    fireEvent.mouseDown(screen.getByRole("option", { name: "Ada Lovelace" }));
    expect(picks.at(-1)).toBe(1);

    fireEvent.input(box, { target: { value: "Ada Lovelac" } });
    expect(picks.at(-1)).toBeNull();
  });

  it("accepts a full name typed in any case when the box is left", () => {
    const picks: (number | null)[] = [];
    render(<Harness onPick={(id) => picks.push(id)} />);
    const box = screen.getByLabelText<HTMLInputElement>("Your name");
    fireEvent.input(box, { target: { value: "  alan TURING " } });
    fireEvent.blur(box);
    expect(picks.at(-1)).toBe(2);
    expect(box.value).toBe("Alan Turing");
  });

  it("adds and removes nothing below the box when it loses focus", () => {
    const { container } = render(<Harness onPick={() => undefined} />);
    const box = screen.getByLabelText("Your name");
    // Everything except the floating list, which takes no room in the page.
    const inFlow = () =>
      [...container.querySelectorAll(".pick > :not([role=listbox])")].map((el) =>
        el.outerHTML.slice(0, 3),
      );
    for (const typed of ["Zed Nobody", "grace hopper"]) {
      fireEvent.input(box, { target: { value: typed } });
      const before = inFlow();
      fireEvent.blur(box);
      expect(inFlow(), typed).toEqual(before);
    }
  });

  it("says so when nobody matches", () => {
    render(<Harness onPick={() => undefined} />);
    fireEvent.input(screen.getByLabelText("Your name"), { target: { value: "Zed" } });
    expect(screen.getByText(/No registered member matches/)).toBeTruthy();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });
});
