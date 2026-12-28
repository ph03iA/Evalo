import { useState } from "react";

/** The picture from Google, or the first letter of the name. The name itself has to stand next to it. */
function Avatar({ person, className = "size-7" }) {
  const [isBroken, setIsBroken] = useState(false);

  if (!person?.profilePicture || isBroken) {
    return (
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center rounded-full bg-base-300 text-xs font-semibold ${className}`}
      >
        {person?.name[0]}
      </span>
    );
  }
  return (
    <img
      src={person.profilePicture}
      alt=""
      referrerPolicy="no-referrer" // Google refuses its pictures to some pages that send one
      onError={() => setIsBroken(true)}
      className={`shrink-0 rounded-full ${className}`}
    />
  );
}

export default Avatar;
