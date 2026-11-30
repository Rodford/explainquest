// Throwaway page to demo the error boundary (EXQ-33, criterion 1).
// Visit /crash-test to watch app/error.tsx catch the crash and show
// "Try again". Safe to delete before your final PR.
export default function CrashTest() {
  throw new Error("Intentional crash to demo the error boundary");
}