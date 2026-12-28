/** One out of a few, as a row of buttons. `options` is a list of { value, label, className }. */
function Choice({ name, options, value, onChange, className = "" }) {
  return (
    <div role="radiogroup" aria-label={name} className={`tabs tabs-box flex-nowrap [--tab-height:calc(var(--size-field)*8)] ${className}`}>
      {options.map((option) => (
        <input
          key={option.value}
          type="radio"
          name={name}
          aria-label={option.label}
          checked={option.value === value}
          onChange={() => onChange(option.value)}
          className={`tab flex-1 font-medium max-sm:px-1.5 text-base-content/70 checked:text-base-content ${option.className ?? ""}`}
        />
      ))}
    </div>
  );
}

export default Choice;
