import { useNavigate } from "react-router";
import { PROBLEMS } from "../data/problems";
import { useCreateSession } from "../hooks/useSessions";
import Dialog from "./Dialog";
import Difficulty from "./Difficulty";

function NewSessionDialog({ ref }) {
  const navigate = useNavigate();
  const { mutate: createSession, isPending, isError } = useCreateSession();

  const handleSubmit = (event) => {
    event.preventDefault();
    const { title, difficulty } = PROBLEMS[new FormData(event.currentTarget).get("problem")];
    createSession(
      { problem: title, difficulty: difficulty.toLowerCase() },
      { onSuccess: ({ session }) => navigate(`/session/${session._id}`) }
    );
  };

  return (
    <Dialog ref={ref} title="New session">
      <form onSubmit={handleSubmit}>
        <fieldset className="mt-1">
          <legend className="text-base-content/70">Which problem do you want to work on?</legend>
          <div className="-mx-3 mt-4 max-h-[50dvh] overflow-y-auto">
            {Object.values(PROBLEMS).map(({ id, title, difficulty }, index) => (
              <label
                key={id}
                className="flex cursor-pointer items-center gap-3 rounded-field px-3 py-2.5 hover:bg-base-200 has-checked:bg-base-200"
              >
                <input type="radio" name="problem" value={id} defaultChecked={index === 0} className="radio radio-sm" />
                <span className="flex-1 font-medium">{title}</span>
                <Difficulty level={difficulty} />
              </label>
            ))}
          </div>
        </fieldset>
        {isError && (
          <p role="alert" className="mt-4 text-error">
            The session could not be created. Please try again.
          </p>
        )}
        <div className="modal-action">
          <button type="button" onClick={() => ref.current.close()} className="btn btn-ghost">
            Cancel
          </button>
          <button disabled={isPending} className="btn btn-primary">
            {isPending ? "Creating..." : "Create session"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default NewSessionDialog;
