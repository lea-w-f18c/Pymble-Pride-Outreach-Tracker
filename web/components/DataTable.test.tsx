import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Column, DataTable, compareValues, sortRows, visibleColumnIds } from "./DataTable";

interface Person {
  id: number;
  name: string;
  age: number | null;
  city: string;
}

const people: Person[] = [
  { id: 1, name: "bob", age: 30, city: "Sydney" },
  { id: 2, name: "Alice", age: 9, city: "Perth" },
  { id: 3, name: "Carl", age: null, city: "Hobart" },
];

const columns: Column<Person>[] = [
  { id: "name", header: "Name", sortBy: (p) => p.name, cell: (p) => p.name },
  { id: "age", header: "Age", priority: 2, sortBy: (p) => p.age, cell: (p) => p.age ?? "-" },
  { id: "city", header: "City", priority: 3, cell: (p) => p.city },
];

afterEach(cleanup);

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent);

describe("sorting rules", () => {
  it("compares numbers as numbers, text without case, and keeps blanks last", () => {
    expect(compareValues(9, 30)).toBeLessThan(0);
    expect(compareValues("alice", "Bob")).toBeLessThan(0);
    expect(compareValues("item 2", "item 10")).toBeLessThan(0);
    expect(compareValues(null, 1)).toBeGreaterThan(0);
    expect(compareValues("", "x")).toBeGreaterThan(0);
  });

  it("keeps blanks at the bottom in both directions and ties in their original order", () => {
    const col = columns[1];
    expect(sortRows(people, col, "asc").map((p) => p.id)).toEqual([2, 1, 3]);
    expect(sortRows(people, col, "desc").map((p) => p.id)).toEqual([1, 2, 3]);
    const ties = [
      { id: 1, name: "x", age: 5, city: "" },
      { id: 2, name: "y", age: 5, city: "" },
    ];
    expect(sortRows(ties, col, "desc").map((p) => p.id)).toEqual([1, 2]);
  });
});

describe("which columns fit", () => {
  it("drops the least important column first as room shrinks", () => {
    const sized: Column<Person>[] = [
      { id: "a", header: "A", cell: () => "", minWidth: 100 },
      { id: "b", header: "B", cell: () => "", priority: 2, minWidth: 100 },
      { id: "c", header: "C", cell: () => "", priority: 3, minWidth: 100 },
    ];
    expect([...visibleColumnIds(sized, 500, false)]).toEqual(["a", "b", "c"]);
    expect([...visibleColumnIds(sized, 250, false)].sort()).toEqual(["a", "b"]);
    expect([...visibleColumnIds(sized, 120, false)]).toEqual(["a"]);
    // The first column always stays, however narrow.
    expect([...visibleColumnIds(sized, 30, false)]).toEqual(["a"]);
    // The actions column takes its own room.
    expect([...visibleColumnIds(sized, 250, true)]).toEqual(["a"]);
  });

  it("shows everything when the room is not known", () => {
    expect(visibleColumnIds(columns, 0, true).size).toBe(3);
  });
});

describe("DataTable", () => {
  it("sorts by a header click, reverses on the second click and marks the column", () => {
    render(<DataTable label="People" rows={people} columns={columns} rowKey={(p) => p.id} />);
    expect(names()).toEqual(["bob", "Alice", "Carl"]); // original order until sorted

    fireEvent.click(screen.getByRole("button", { name: /Name/ }));
    expect(names()).toEqual(["Alice", "bob", "Carl"]);
    expect(screen.getByRole("columnheader", { name: /Name/ }).getAttribute("aria-sort")).toBe(
      "ascending",
    );

    fireEvent.click(screen.getByRole("button", { name: /Name/ }));
    expect(names()).toEqual(["Carl", "bob", "Alice"]);
    expect(screen.getByRole("columnheader", { name: /Name/ }).getAttribute("aria-sort")).toBe(
      "descending",
    );

    fireEvent.click(screen.getByRole("button", { name: /Age/ }));
    expect(names()).toEqual(["Alice", "bob", "Carl"]); // blank age last
  });

  it("only makes columns with a sort value clickable", () => {
    render(<DataTable label="People" rows={people} columns={columns} rowKey={(p) => p.id} />);
    expect(screen.queryByRole("button", { name: /City/ })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "City" })).toBeTruthy();
  });

  it("starts sorted when asked", () => {
    render(
      <DataTable
        label="People"
        rows={people}
        columns={columns}
        rowKey={(p) => p.id}
        initialSort={{ column: "name", dir: "desc" }}
      />,
    );
    expect(names()).toEqual(["Carl", "bob", "Alice"]);
  });

  it("shows an action button per row, hides it where not allowed and reports the row", () => {
    const onEdit = vi.fn();
    render(
      <DataTable
        label="People"
        rows={people}
        columns={columns}
        rowKey={(p) => p.id}
        actions={[
          {
            label: (p) => `Edit ${p.name}`,
            icon: "edit",
            onClick: onEdit,
            show: (p) => p.id !== 3,
          },
        ]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Edit Carl" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit Alice" }));
    expect(onEdit).toHaveBeenCalledWith(people[1]);
  });

  it("says so when there is nothing to show", () => {
    render(
      <DataTable
        label="People"
        rows={[]}
        columns={columns}
        rowKey={(p) => p.id}
        empty="No people."
      />,
    );
    expect(screen.getByText("No people.")).toBeTruthy();
  });
});
