import DailyQuests from "@/components/DailyQuests";
import ScreenLinks from "@/components/ScreenLinks";

export default function Home() {
  return (
    <main className="container">
      <ScreenLinks />
      <h1>ExplainQuest</h1>
      <p>Learn it. Explain it. Master it.</p>

      <DailyQuests />
      <section className="panel">
        <h2>Development Environment</h2>
        <p>ExplainQuest is running successfully.</p>
        <p>AI Evaluation System - In Development</p>
      </section>
    </main>
  );
}