const names = [
  "Anika Shah",
  "Leo Brooks",
  "Mira Chen",
  "Omar Khan",
  "Sofia Reyes",
  "Hana Kim",
  "Arun Das",
  "Ella Young",
  "Dev Patel",
  "Idris Hall",
  "Amaya Costa",
  "Ethan Ali",
];
const cities = ["London", "Tokyo", "Paris", "Mumbai", "Berlin", "Cairo"];
const brands = ["Lumina", "Atlas", "Orbit", "Nova", "Vertex", "Echo"];
const n = (i, max) => (i % max) + 1;
const rows = (count, fn) =>
  Array.from({ length: count }, (_, i) => [i + 1, ...fn(i)]);
const day = (i) => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - Math.floor(i / 28));
  d.setUTCDate((i % 28) + 1);
  return d.toISOString().slice(0, 10);
};
const persons = rows(36, (i) => [
  names[i % 12] + " " + String.fromCharCode(65 + Math.floor(i / 12)),
  cities[(i * 5) % 6],
]);
const prices = [249, 399, 149, 850, 559, 420, 125, 899, 629, 300, 150, 179];
const orders = rows(84, (i) => [n(i, 18), day(i)]);
const lineItems = rows(210, (i) => [
  n(i, 84),
  n(i * 5 + Math.floor(i / 84), 12),
  n(i, 4),
  prices[(i * 5 + Math.floor(i / 84)) % 12],
]);
function demo(slug, name, description, examples, spec) {
  const tables = Object.entries(spec).map(([key, [fields, data]], i) => {
    const columns = ("id:INT " + fields).split(" ").map((f) => {
      const [name, kind = "VARCHAR"] = f.split(":"),
        ref = kind.startsWith("@")
          ? { table: kind.slice(1), column: "id" }
          : undefined,
        type = ref ? "INT" : kind;
      return {
        keyId: name,
        name,
        type,
        pk: name === "id",
        auto: name === "id",
        required: true,
        size: type === "VARCHAR" ? "120" : type === "DECIMAL" ? "10,2" : "",
        ref,
      };
    });
    return {
      name: key,
      keyId: key,
      position: { x: (i % 3) * 340, y: Math.floor(i / 3) * 335 },
      columns,
      rows: data.map((row) =>
        Object.fromEntries(columns.map((c, j) => [c.name, row[j]])),
      ),
    };
  });
  return { slug, name, description, examples, tables };
}
const depts = [
  "Engineering",
  "Design",
  "Science",
  "Arts",
  "Economics",
  "Architecture",
];
export const demos = [
  demo(
    "shop",
    "E-Commerce",
    "Explore customer purchases, product reviews, and payments.",
    [
      "Show the top 5 products by total units sold.",
      "Find customers who purchased more than five products last month.",
      "Which categories have the most products?",
    ],
    {
      Customers: ["name city", persons],
      Categories: [
        "name",
        rows(4, (i) => [["Stationery", "Home", "Audio", "Outdoors"][i]]),
      ],
      Products: [
        "name category_id:@Categories price:DECIMAL",
        rows(12, (i) => [
          [
            "Journal",
            "Table lamp",
            "Headphones",
            "Hammock",
            "Fountain pen",
            "Wall clock",
            "Speaker",
            "Trail pack",
            "Desk pad",
            "Vase",
            "Earbuds",
            "Tent",
          ][i],
          n(i, 4),
          prices[i],
        ]),
      ],
      Orders: ["customer_id:@Customers order_date:DATE", orders],
      Order_Items: [
        "order_id:@Orders product_id:@Products quantity:INT unit_price:DECIMAL",
        lineItems,
      ],
      Payments: [
        "order_id:@Orders amount:DECIMAL method",
        rows(84, (i) => [
          i + 1,
          lineItems.reduce((s, r) => s + (r[1] === i + 1 ? r[3] * r[4] : 0), 0),
          i % 2 ? "Card" : "Transfer",
        ]),
      ],
      Reviews: [
        "customer_id:@Customers product_id:@Products rating:INT",
        rows(48, (i) => [n(i, 36), n(i * 7, 12), n(i * 3, 5)]),
      ],
    },
  ),
  demo(
    "health",
    "Healthcare Management",
    "Follow appointments, clinicians, and patient records.",
    [
      "Show all doctors who have more than 10 appointments this month.",
      "Count patients in each city.",
    ],
    {
      Patients: ["name city", persons],
      Departments: [
        "name",
        rows(4, (i) => [
          ["Neurology", "Cardiology", "Pediatrics", "Radiology"][i],
        ]),
      ],
      Doctors: [
        "name department_id:@Departments",
        rows(8, (i) => ["Dr. " + names[i], n(i, 4)]),
      ],
      Appointments: [
        "patient_id:@Patients doctor_id:@Doctors appointment_date:DATE",
        rows(168, (i) => [
          n(i * 5, 36),
          i % 3 === 0 ? 1 : n(i, 8),
          day(Math.floor(i / 2)),
        ]),
      ],
      Prescriptions: [
        "appointment_id:@Appointments medication",
        rows(73, (i) => [i * 2 + 1, "Sample " + n(i, 5)]),
      ],
      Medical_Records: [
        "patient_id:@Patients record_date:DATE notes",
        rows(72, (i) => [
          n(i, 36),
          day(i + 28),
          i % 2 ? "Follow-up" : "Initial visit",
        ]),
      ],
    },
  ),
  demo(
    "sales",
    "Electronics Sales",
    "Compare television brands, revenue, and inventory across stores.",
    [
      "Which television brand generated the highest revenue?",
      "List stores with fewer than 10 units of any product.",
    ],
    {
      Brands: ["name", rows(6, (i) => [brands[i]])],
      Products: [
        "name brand_id:@Brands category price:DECIMAL",
        rows(12, (i) => [
          brands[i % 6] + " " + (i + 21),
          n(i, 6),
          i < 8 ? "Television" : "Speaker",
          prices[i],
        ]),
      ],
      Customers: ["name city", persons],
      Stores: ["name city", rows(6, (i) => ["Branch " + (i + 1), cities[i]])],
      Orders: [
        "customer_id:@Customers order_date:DATE store_id:@Stores",
        orders.map((r) => [...r, n(r[0], 6)]),
      ],
      Order_Items: [
        "order_id:@Orders product_id:@Products quantity:INT unit_price:DECIMAL",
        lineItems,
      ],
      Inventory: [
        "store_id:@Stores product_id:@Products stock:INT",
        rows(72, (i) => [Math.floor(i / 12) + 1, n(i, 12), (i * 7) % 57]),
      ],
    },
  ),
  demo(
    "flight",
    "Airline Management",
    "Trace flight routes, aircraft, passengers, and bookings.",
    [
      "Find the five airlines with the highest number of flights.",
      "Count bookings by flight.",
    ],
    {
      Airlines: ["name", rows(6, (i) => [brands[i] + " Air"])],
      Airports: [
        "name city",
        rows(6, (i) => [cities[i] + " International", cities[i]]),
      ],
      Aircraft: [
        "airline_id:@Airlines model capacity:INT",
        rows(21, (i) => [n(i, 6), "A" + (300 + i), 120 + i * 4]),
      ],
      Pilots: [
        "airline_id:@Airlines name",
        rows(12, (i) => [n(i, 6), names[i]]),
      ],
      Flights: [
        "airline_id:@Airlines aircraft_id:@Aircraft origin_id:@Airports destination_id:@Airports pilot_id:@Pilots departure_date:DATE",
        rows(100, (i) => [
          n(i % 21, 6),
          n(i, 21),
          n(i, 6),
          n(i + 1, 6),
          n(i % 21, 12),
          day(i),
        ]),
      ],
      Passengers: ["name city", persons],
      Bookings: [
        "passenger_id:@Passengers flight_id:@Flights fare:DECIMAL",
        rows(240, (i) => [n(i, 36), n(i, 100), 100 + ((i * 37) % 800)]),
      ],
    },
  ),
  demo(
    "sport",
    "Sports Management",
    "Rank players and teams across matches and tournaments.",
    [
      "Find the top five players with the highest number of goals.",
      "How many players are on each team?",
    ],
    {
      Teams: ["name", rows(6, (i) => [cities[i] + " United"])],
      Players: [
        "name team_id:@Teams",
        persons.map(([id, name]) => [id, name, n(id - 1, 6)]),
      ],
      Tournaments: ["name", rows(3, (i) => [brands[i] + " Cup"])],
      Matches: [
        "home_team_id:@Teams away_team_id:@Teams tournament_id:@Tournaments match_date:DATE",
        rows(54, (i) => [
          n(i, 6),
          n(i + 1, 6),
          n(Math.floor(i / 6), 3),
          day(i),
        ]),
      ],
      Player_Statistics: [
        "player_id:@Players match_id:@Matches goals:INT assists:INT",
        rows(216, (i) => [
          n(i, 36),
          n(i, 54),
          (i * i + 3 * i + Math.floor(i / 9)) % 5,
          i % 3,
        ]),
      ],
      Coaches: ["name team_id:@Teams", rows(6, (i) => [names[i + 6], i + 1])],
    },
  ),
  demo(
    "education",
    "Education Management",
    "Analyze departments, enrollment, and academic performance.",
    [
      "Find the average CGPA of students in each department.",
      "Show the courses with the most enrollments.",
    ],
    {
      Departments: ["name", rows(6, (i) => [depts[i]])],
      Students: [
        "name department_id:@Departments cgpa:DECIMAL",
        persons.map(([id, name]) => [
          id,
          name,
          n(id, 6),
          5 + ((id * 13) % 50) / 10,
        ]),
      ],
      Faculty: [
        "name department_id:@Departments",
        rows(12, (i) => [names[i], n(i, 6)]),
      ],
      Courses: [
        "name faculty_id:@Faculty department_id:@Departments",
        rows(12, (i) => [depts[i % 6] + " " + (i + 101), i + 1, n(i, 6)]),
      ],
      Enrollments: [
        "student_id:@Students course_id:@Courses enrolled_on:DATE",
        rows(108, (i) => [
          n(i, 36),
          n(i + Math.floor(i / 36), 12),
          day(i + 28),
        ]),
      ],
      Results: [
        "enrollment_id:@Enrollments score:INT",
        rows(108, (i) => [i + 1, 50 + ((i * 7) % 51)]),
      ],
    },
  ),
];
