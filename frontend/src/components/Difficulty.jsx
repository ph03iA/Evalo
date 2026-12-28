const LEVELS = ["easy", "medium", "hard"];

/** Three bars like the signal of a phone, and the word next to them. */
function Difficulty({ level }) {
  const index = LEVELS.indexOf(level?.toLowerCase());

  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-base-content/70 capitalize">
      <svg aria-hidden="true" viewBox="0 0 11 10" className="h-2.5 fill-current">
        {LEVELS.map((name, bar) => (
          <rect key={name} x={bar * 4} y={6 - bar * 3} width="3" height={4 + bar * 3} rx="1" opacity={bar > index ? 0.3 : 1} />
        ))}
      </svg>
      {level}
    </span>
  );
}

export default Difficulty;
