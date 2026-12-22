import Link from "next/link";
import { questions } from "./questions";
import "./pages.css";

/** Every answer lies open on one long sheet. The marks of the knife stand where one ends. */
export function Faq() {
  return (
    <div className="page faq">
      <div className="faq-side">
        <h1>Questions about cards, print and privacy</h1>
        <p>If yours is not here, the editor may answer it faster than a page can.</p>
        <Link className="btn" href="/editor/">
          Open the editor
        </Link>
      </div>
      <div className="faq-sheet">
        {questions.map(({ ask, answer }) => (
          <section key={ask}>
            <h2>{ask}</h2>
            <p>{answer}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
