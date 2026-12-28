import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ChevronRight, Search } from "lucide-react";
import Choice from "../components/Choice";
import Difficulty from "../components/Difficulty";
import Navbar from "../components/Navbar";
import { PROBLEMS } from "../data/problems";
import { useTitle } from "../hooks/useTitle";

const problems = Object.values(PROBLEMS);

// only the levels that exist, each with the number of its problems
const LEVELS = [
  { value: "", label: `All ${problems.length}` },
  ...["Easy", "Medium", "Hard"]
    .map((level) => ({ level, count: problems.filter((problem) => problem.difficulty === level).length }))
    .filter(({ count }) => count > 0)
    .map(({ level, count }) => ({ value: level, label: `${level} ${count}` })),
];

function ProblemsPage() {
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  useTitle("Problems");

  // Scroll to top when page loads
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const shown = problems.filter(
    ({ title, category, difficulty }) =>
      (!level || difficulty === level) && `${title} ${category}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-3xl font-bold tracking-tight">Problems</h1>
        <p className="mt-2 text-base-content/70">Practice on your own, or pick one of these when you start a session.</p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <label className="input w-full sm:flex-1">
            <Search className="size-4 text-base-content/70" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by title or topic"
              aria-label="Search by title or topic"
            />
          </label>
          <Choice name="Difficulty" options={LEVELS} value={level} onChange={setLevel} />
        </div>

        <ul className="mt-6 divide-y divide-base-300 border-t border-base-300">
          {shown.map(({ id, title, difficulty, category, description }) => (
            <li key={id}>
              <Link
                to={`/problem/${id}`}
                className="-mx-3 flex items-center gap-4 rounded-field px-3 py-4 hover:bg-base-200"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3">
                    <h2 className="font-semibold">{title}</h2>
                    <Difficulty level={difficulty} />
                    <span className="text-sm text-base-content/70 max-sm:w-full">{category}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-base-content/70">{description.text}</p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-base-content/70" />
              </Link>
            </li>
          ))}
        </ul>
        {shown.length === 0 && <p className="py-8 text-base-content/70">No problems match your search.</p>}
      </main>
    </>
  );
}

export default ProblemsPage;
