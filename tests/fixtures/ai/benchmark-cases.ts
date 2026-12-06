
const topics = [
  {
    id: "oop",
    topic: "Object-Oriented Programming",
    referenceNotes:
      "Classes define the properties and behaviors of objects. " +
      "Encapsulation protects internal data by controlling access to it. " +
      "Inheritance allows a class to reuse or extend behavior from another class. " +
      "These concepts help organize software.",
    concepts: [
      "Classes define object properties and behavior",
      "Encapsulation protects internal data",
      "Inheritance supports code reuse or extension",
    ],
    correct:
      "A class is a blueprint describing what an object contains and does. " +
      "Objects can keep their internal information protected through controlled access. " +
      "A child class can build upon functionality provided by a parent class.",
    partial:
      "Classes describe the information and actions that objects have.",
    incorrect:
      "Classes are physical computer components. " +
      "Encapsulation makes private information public. " +
      "Inheritance prevents classes from sharing functionality.",
  },
  {
    id: "loops",
    topic: "Programming Loops",
    referenceNotes:
      "Loops repeat a block of instructions. " +
      "A while loop checks its condition before executing the body. " +
      "If the condition never becomes false, the loop may continue indefinitely. " +
      "These features allow programmers to automate repeated operations.",
    concepts: [
      "Loops repeat instructions",
      "While loops check the condition before execution",
      "An unchanged true condition can cause an infinite loop",
    ],
    correct:
      "A loop runs the same group of commands multiple times. " +
      "A while statement tests whether it should continue before each pass. " +
      "If that test always succeeds, execution can continue forever.",
    partial:
      "Loops allow instructions to be repeated multiple times.",
    incorrect:
      "Loops execute instructions only once. " +
      "A while loop always checks its condition after the body. " +
      "A loop automatically stops even if its condition stays true.",
  },
  {
    id: "arrays",
    topic: "Java Arrays",
    referenceNotes:
      "A Java array stores multiple elements of the same declared type. " +
      "Elements are accessed using zero-based indexes. " +
      "An array has a fixed length after creation. " +
      "Arrays provide an organized way to store related values.",
    concepts: [
      "Arrays store elements of the same declared type",
      "Array indexing begins at zero",
      "Java arrays have a fixed length",
    ],
    correct:
      "A Java array groups values that share a declared data type. " +
      "The first position is numbered zero. " +
      "Once the array is created, its number of positions cannot change.",
    partial:
      "A Java array stores multiple values of the same declared type.",
    incorrect:
      "Java arrays require every element to have a different type. " +
      "The first array index is one. " +
      "An existing array automatically grows whenever values are added.",
  },
  {
    id: "functions",
    topic: "Programming Functions",
    referenceNotes:
      "Functions organize reusable blocks of code that perform specific tasks. " +
      "Parameters allow functions to receive input values. " +
      "A return statement can provide a result to the calling code. " +
      "Functions help reduce unnecessary duplication.",
    concepts: [
      "Functions provide reusable blocks of code",
      "Parameters allow functions to receive input",
      "Return statements provide results to callers",
    ],
    correct:
      "A function packages instructions so they can be used repeatedly. " +
      "It can accept information through its defined inputs. " +
      "It may send a calculated value back to the code that invoked it.",
    partial:
      "Functions allow programmers to reuse a block of instructions.",
    incorrect:
      "Functions cannot be reused. " +
      "Parameters prevent information from entering a function. " +
      "Return statements permanently delete the calculated result.",
  },
  {
    id: "conditionals",
    topic: "Conditional Statements",
    referenceNotes:
      "Conditional statements control which instructions execute based on a condition. " +
      "An if block executes when its condition is true. " +
      "An associated else block executes when that condition is false. " +
      "This allows programs to make decisions.",
    concepts: [
      "Conditionals control execution based on conditions",
      "If blocks execute when their condition is true",
      "Else blocks execute when the condition is false",
    ],
    correct:
      "Conditional logic lets a program choose between different paths. " +
      "The if branch runs when its test succeeds. " +
      "The alternative else branch runs when that test fails.",
    partial:
      "Conditional statements let a program make decisions based on conditions.",
    incorrect:
      "Conditional statements always execute every branch regardless of conditions. " +
      "An if block runs only when its condition is false. " +
      "An else block runs only when the same condition is true.",
  },
];

export const benchmarkCases = topics.flatMap((topic) => [
  {
    id: `${topic.id}-correct`,
    topic: topic.topic,
    difficulty: "beginner" as const,
    classification: "correct",
    referenceNotes: topic.referenceNotes,
    explanation: topic.correct,
    expectedStrengths: topic.concepts,
    expectedGaps: [],
  },
  {
    id: `${topic.id}-partial`,
    topic: topic.topic,
    difficulty: "beginner" as const,
    classification: "partially-correct",
    referenceNotes: topic.referenceNotes,
    explanation: topic.partial,
    expectedStrengths: topic.concepts.slice(0, 1),
    expectedGaps: topic.concepts.slice(1),
  },
  {
    id: `${topic.id}-incorrect`,
    topic: topic.topic,
    difficulty: "beginner" as const,
    classification: "incorrect",
    referenceNotes: topic.referenceNotes,
    explanation: topic.incorrect,
    expectedStrengths: [],
    expectedGaps: topic.concepts,
  },
]);
