import ScreenLinks from "@/components/ScreenLinks";
import AccountPanel from "@/components/auth/AccountPanel";

export default function StudentAccount() {
  return (
    <main className="container">
      <ScreenLinks />
      <h1>Student account</h1>
      <AccountPanel />
    </main>
  );
}
