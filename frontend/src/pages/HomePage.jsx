import { useEffect } from "react";
import toast from "react-hot-toast";
import { signInUrl } from "../api/auth";
import Demo from "../components/Demo";
import Navbar from "../components/Navbar";

const STEPS = [
  ["Start a session", "Pick a problem. The editor opens with starter code."],
  ["Send the link", "Your candidate signs in with Google and lands right in the session."],
  ["Talk and code", "You see each other, and every change while it is typed."],
];

const FEATURES = [
  ["One file, two cursors", "You both type at the same time. Reload the page, and the code is still there."],
  ["Video without another app", "The call goes from browser to browser. Nothing is recorded."],
  ["Run it right away", "JavaScript and Python run in the browser, with the output next to the code."],
  ["A clean end", "When you end the session, the code and the chat are deleted."],
];

function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
      <path fill="#ea4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285f4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#fbbc05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34a853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function HomePage() {
  useEffect(() => {
    // the backend adds this when Google sign-in was cancelled or failed
    if (new URLSearchParams(window.location.search).has("signin")) {
      toast.error("You are not signed in. Please try again.", { id: "signin" });
    }
  }, []);

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid items-center gap-10 py-12 sm:py-20 xl:grid-cols-[6fr_7fr] xl:gap-14 xl:py-28">
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl xl:text-[3.5rem] xl:leading-[1.05]">
              The whole coding interview in one tab
            </h1>
            <p className="mt-5 max-w-md text-lg text-pretty text-base-content/70">
              A shared editor, a video call and a chat, side by side. You send one link, and your candidate is in.
            </p>
            <a href={signInUrl()} className="btn mt-8 btn-primary btn-lg">
              <GoogleLogo />
              Continue with Google
            </a>
          </div>
          <Demo />
        </div>

        <section className="border-t border-base-300 py-12 sm:py-16">
          <h2 className="text-2xl font-bold tracking-tight">How it works</h2>
          <ol className="mt-8 grid gap-8 sm:grid-cols-3">
            {STEPS.map(([title, text], index) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-base-200 font-semibold">{index + 1}</span>
                <div>
                  <h3 className="pt-1 font-semibold">{title}</h3>
                  <p className="mt-1 text-base-content/70">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-base-300 py-12 sm:py-16">
          <h2 className="text-2xl font-bold tracking-tight">What you get</h2>
          <dl className="mt-8 grid gap-x-14 gap-y-8 sm:grid-cols-2">
            {FEATURES.map(([title, text]) => (
              <div key={title}>
                <dt className="font-semibold">{title}</dt>
                <dd className="mt-1 text-pretty text-base-content/70">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </>
  );
}

export default HomePage;
