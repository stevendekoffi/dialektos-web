import { addDays, formatISO } from "date-fns";
import { getTodayIsoInParis } from "@/lib/domain/renewal";
import type { CefrLevel } from "@/lib/domain/cefr";
import type { LearnerStatus } from "@/lib/domain/status";
import type {
  ActionReport,
  Company,
  FinanceOperationEntry,
  LearnerCheckin,
  LearnerDetail,
  LearnerEvent,
  LiveSessionAttendance,
  Plan,
  SchoolClass,
  Subscription,
  Teacher,
  TeacherActionRate,
} from "@/lib/data/types";

export const SEED_PLANS: Plan[] = [
  {
    id: "plan-booster",
    slug: "booster",
    name: "Booster",
    description:
      "Core 1-on-1 English coaching for steady workplace fluency, weekly speaking sessions, and CEFR tracking.",
    priceAmount: 75000,
    currency: "XOF",
    billingPeriodDays: 30,
    sessionsPerMonth: 4,
    isActive: true,
  },
  {
    id: "plan-booster-plus",
    slug: "booster-plus",
    name: "Booster+",
    description:
      "Accelerated fluency program combining high-frequency 1-on-1 sessions with async speaking feedback.",
    priceAmount: 135000,
    currency: "XOF",
    billingPeriodDays: 30,
    sessionsPerMonth: 8,
    isActive: true,
  },
  {
    id: "plan-cep",
    slug: "cep",
    name: "CEP",
    description:
      "Corporate Executive Program tailored for leadership communication, board briefings, and negotiations.",
    priceAmount: 250000,
    currency: "XOF",
    billingPeriodDays: 30,
    sessionsPerMonth: 4,
    isActive: true,
  },
];

export const SEED_COMPANIES: Company[] = [
  { id: "comp-bbva", name: "BBVA", domain: "bbva-corp.es", countryCode: "ES" },
  {
    id: "comp-schneider",
    name: "Schneider Electric",
    domain: "schneider-el.fr",
    countryCode: "FR",
  },
  {
    id: "comp-orange-af",
    name: "Orange Middle East & Africa",
    domain: "orange-mea.sn",
    countryCode: "SN",
  },
  {
    id: "comp-ecobank",
    name: "Ecobank Transnational",
    domain: "ecobank-group.tg",
    countryCode: "TG",
  },
  {
    id: "comp-ocp",
    name: "OCP Group",
    domain: "ocpgroup.ma",
    countryCode: "MA",
  },
  {
    id: "comp-samsung",
    name: "Samsung SDS",
    domain: "samsung-sds.kr",
    countryCode: "KR",
  },
  {
    id: "comp-siemens",
    name: "Siemens Energy",
    domain: "siemens-energy.de",
    countryCode: "DE",
  },
  {
    id: "comp-mtn",
    name: "MTN Group",
    domain: "mtn-corp.za",
    countryCode: "ZA",
  },
  {
    id: "comp-total",
    name: "TotalEnergies Africa",
    domain: "totalenergies-af.ci",
    countryCode: "CI",
  },
  {
    id: "comp-capgemini",
    name: "Capgemini Engineering",
    domain: "capgemini-eng.fr",
    countryCode: "FR",
  },
];

export const SEED_TEACHERS: Teacher[] = [
  {
    id: "teacher-1",
    profileId: null,
    fullName: "Claire Vance",
    email: "c.vance@dialektos.io",
    phoneCountryCode: "+44",
    phoneNumber: "7700 900123",
    countryCode: "GB",
    classesTaught: ["B2", "C1"],
    paymentMethods: [
      { method: "Wave", phoneNumber: "+221 77 450 12 88" },
      { method: "Djamo", phoneNumber: "+225 07 48 92 10 34" },
    ],
    specialties: ["CEP Coaching", "Finance", "Presentations"],
    status: "active",
  },
  {
    id: "teacher-2",
    profileId: null,
    fullName: "Marcus Sterling",
    email: "m.sterling@dialektos.io",
    phoneCountryCode: "+1",
    phoneNumber: "415 555 0192",
    countryCode: "US",
    classesTaught: ["B1", "B2", "C1"],
    paymentMethods: [
      { method: "MoMo", phoneNumber: "+225 05 64 21 89 00" },
      { method: "Cash", phoneNumber: "+1 415 555 0192" },
    ],
    specialties: ["Tech & Engineering", "Product Management"],
    status: "active",
  },
  {
    id: "teacher-3",
    profileId: null,
    fullName: "Amélie Moreau",
    email: "a.moreau@dialektos.io",
    phoneCountryCode: "+225",
    phoneNumber: "07 58 31 44 19",
    countryCode: "CI",
    classesTaught: ["A1", "A2", "B1", "B2"],
    paymentMethods: [
      { method: "OM", phoneNumber: "+225 07 58 31 44 19" },
      { method: "Wave", phoneNumber: "+225 07 58 31 44 19" },
      { method: "Djamo", phoneNumber: "+225 01 40 22 98 11" },
    ],
    specialties: ["B1-B2 Fluency", "Cross-Cultural Comms"],
    status: "active",
  },
  {
    id: "teacher-4",
    profileId: null,
    fullName: "David O'Connor",
    email: "d.oconnor@dialektos.io",
    phoneCountryCode: "+221",
    phoneNumber: "77 612 34 90",
    countryCode: "SN",
    classesTaught: ["B2", "C1"],
    paymentMethods: [
      { method: "OM", phoneNumber: "+221 77 612 34 90" },
      { method: "Wave", phoneNumber: "+221 77 612 34 90" },
    ],
    specialties: ["Negotiation", "Legal & Compliance"],
    status: "active",
  },
  {
    id: "teacher-5",
    profileId: null,
    fullName: "Rachel Chen",
    email: "r.chen@dialektos.io",
    phoneCountryCode: "+33",
    phoneNumber: "6 12 84 93 20",
    countryCode: "FR",
    classesTaught: ["A2", "B1", "B2"],
    paymentMethods: [
      { method: "Djamo", phoneNumber: "+225 07 88 12 45 67" },
      { method: "Cash", phoneNumber: "+33 6 12 84 93 20" },
    ],
    specialties: ["Booster+ Track", "Intensive Bootcamps"],
    status: "active",
  },
  {
    id: "teacher-6",
    profileId: null,
    fullName: "Thomas Bennett",
    email: "t.bennett@dialektos.io",
    phoneCountryCode: "+237",
    phoneNumber: "6 77 45 12 98",
    countryCode: "CM",
    classesTaught: ["B1", "B1+", "B2", "C1"],
    paymentMethods: [
      { method: "OM", phoneNumber: "+237 6 99 12 34 56" },
      { method: "MoMo", phoneNumber: "+237 6 77 45 12 98" },
    ],
    specialties: ["C1-C2 Mastery", "Board Briefings"],
    status: "active",
  },
  {
    id: "teacher-7",
    profileId: null,
    fullName: "Nadine Koffi",
    email: "n.koffi@dialektos.io",
    phoneCountryCode: "+225",
    phoneNumber: "05 44 19 82 70",
    countryCode: "CI",
    classesTaught: ["A1", "A2"],
    paymentMethods: [{ method: "MoMo", phoneNumber: "+225 05 44 19 82 70" }],
    specialties: ["Beginner Foundations"],
    status: "churn",
  },
];

interface LearnerSeedTuple {
  id: string;
  fullName: string;
  email: string;
  englishLevel: CefrLevel;
  planId: string;
  daysOffset: number;
  countryCode: string;
  status: LearnerStatus;
  companyId: string;
  teacherId: string;
  notes: string;
}

const LEARNER_SEED_DATA: LearnerSeedTuple[] = [
  {
    id: "lrn-01",
    fullName: "Alejandro Morales",
    email: "a.morales@bbva-corp.es",
    englishLevel: "B2",
    planId: "plan-cep",
    daysOffset: 3,
    countryCode: "ES",
    status: "active",
    companyId: "comp-bbva",
    teacherId: "teacher-1",
    notes: "Preparing Q1 EMEA executive steering committee presentation.",
  },
  {
    id: "lrn-02",
    fullName: "Camille Laurent",
    email: "camille.laurent@schneider-el.fr",
    englishLevel: "C1",
    planId: "plan-booster-plus",
    daysOffset: 18,
    countryCode: "FR",
    status: "active",
    companyId: "comp-schneider",
    teacherId: "teacher-6",
    notes: "Strong comprehension; focusing on concise diplomatic phrasing.",
  },
  {
    id: "lrn-03",
    fullName: "Daichi Takahashi",
    email: "d.takahashi@samsung-sds.kr",
    englishLevel: "B1",
    planId: "plan-booster",
    daysOffset: 5,
    countryCode: "JP",
    status: "active",
    companyId: "comp-samsung",
    teacherId: "teacher-5",
    notes: "Weekly standup facilitation practice.",
  },
  {
    id: "lrn-04",
    fullName: "Elena Kowalska",
    email: "elena.kowalska@siemens-energy.de",
    englishLevel: "B2",
    planId: "plan-booster",
    daysOffset: 14,
    countryCode: "PL",
    status: "paused",
    companyId: "comp-siemens",
    teacherId: "teacher-2",
    notes: "Paused during product migration sprint; resumes next month.",
  },
  {
    id: "lrn-05",
    fullName: "Fernanda Oliveira",
    email: "f.oliveira@bbva-corp.es",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 26,
    countryCode: "BR",
    status: "active",
    companyId: "comp-bbva",
    teacherId: "teacher-1",
    notes: "Investor relations and quarterly risk review coaching.",
  },
  {
    id: "lrn-06",
    fullName: "Ji-Hoon Park",
    email: "jh.park@samsung-sds.kr",
    englishLevel: "B1",
    planId: "plan-booster-plus",
    daysOffset: 1,
    countryCode: "KR",
    status: "active",
    companyId: "comp-samsung",
    teacherId: "teacher-5",
    notes: "Renewal reminder sent to L&D sponsor.",
  },
  {
    id: "lrn-07",
    fullName: "Katharina Bauer",
    email: "k.bauer@siemens-energy.de",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 22,
    countryCode: "DE",
    status: "active",
    companyId: "comp-siemens",
    teacherId: "teacher-4",
    notes: "Contract negotiation simulations for offshore wind tenders.",
  },
  {
    id: "lrn-08",
    fullName: "Lukas Weber",
    email: "lukas.weber@siemens-energy.de",
    englishLevel: "B2",
    planId: "plan-booster",
    daysOffset: 0,
    countryCode: "DE",
    status: "churn",
    companyId: "comp-siemens",
    teacherId: "teacher-2",
    notes: "Seat reassigned after role change.",
  },
  {
    id: "lrn-09",
    fullName: "Mateo Hernández",
    email: "m.hernandez@bbva-corp.es",
    englishLevel: "A2",
    planId: "plan-booster",
    daysOffset: 11,
    countryCode: "MX",
    status: "active",
    companyId: "comp-bbva",
    teacherId: "teacher-3",
    notes: "Building foundational workplace vocabulary.",
  },
  {
    id: "lrn-10",
    fullName: "Nadia Benali",
    email: "nadia.benali@capgemini-eng.fr",
    englishLevel: "B2",
    planId: "plan-booster-plus",
    daysOffset: 4,
    countryCode: "FR",
    status: "paused",
    companyId: "comp-capgemini",
    teacherId: "teacher-3",
    notes: "Parental leave pause; scheduled follow-up before renewal.",
  },
  // Additional 30 learners across Africa, Europe, Francophone, Anglophone & US hubs
  {
    id: "lrn-11",
    fullName: "Amina Diallo",
    email: "amina.diallo@orange-mea.sn",
    englishLevel: "B2",
    planId: "plan-cep",
    daysOffset: 19,
    countryCode: "SN",
    status: "active",
    companyId: "comp-orange-af",
    teacherId: "teacher-6",
    notes: "West Africa regional leadership communications.",
  },
  {
    id: "lrn-12",
    fullName: "Benoît Kouassi",
    email: "b.kouassi@totalenergies-af.ci",
    englishLevel: "B1",
    planId: "plan-booster-plus",
    daysOffset: 6,
    countryCode: "CI",
    status: "active",
    companyId: "comp-total",
    teacherId: "teacher-3",
    notes: "Offshore operations weekly reporting in English.",
  },
  {
    id: "lrn-13",
    fullName: "Chidi Okafor",
    email: "chidi.okafor@mtn-corp.za",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 24,
    countryCode: "NG",
    status: "active",
    companyId: "comp-mtn",
    teacherId: "teacher-1",
    notes: "Fintech regulatory briefings across Anglophone Africa.",
  },
  {
    id: "lrn-14",
    fullName: "Fatima Zahra El Amrani",
    email: "fz.elamrani@ocpgroup.ma",
    englishLevel: "B2",
    planId: "plan-booster",
    daysOffset: -2,
    countryCode: "MA",
    status: "active",
    companyId: "comp-ocp",
    teacherId: "teacher-4",
    notes: "Subscription expired; pending Q1 budget sign-off.",
  },
  {
    id: "lrn-15",
    fullName: "Grace Wanjiku",
    email: "grace.wanjiku@mtn-corp.za",
    englishLevel: "C1",
    planId: "plan-booster-plus",
    daysOffset: 9,
    countryCode: "KE",
    status: "active",
    companyId: "comp-mtn",
    teacherId: "teacher-2",
    notes: "East Africa enterprise partnerships.",
  },
  {
    id: "lrn-16",
    fullName: "Hicham Trabelsi",
    email: "h.trabelsi@capgemini-eng.fr",
    englishLevel: "B2",
    planId: "plan-cep",
    daysOffset: 27,
    countryCode: "TN",
    status: "active",
    companyId: "comp-capgemini",
    teacherId: "teacher-6",
    notes: "Client delivery governance calls.",
  },
  {
    id: "lrn-17",
    fullName: "Jean-Paul Mbarga",
    email: "jp.mbarga@totalenergies-af.ci",
    englishLevel: "A2",
    planId: "plan-booster",
    daysOffset: 15,
    countryCode: "CM",
    status: "active",
    companyId: "comp-total",
    teacherId: "teacher-3",
    notes: "Email clarity and daily project updates.",
  },
  {
    id: "lrn-18",
    fullName: "Koffi Mensah",
    email: "koffi.mensah@ecobank-group.tg",
    englishLevel: "B2",
    planId: "plan-booster-plus",
    daysOffset: 2,
    countryCode: "GH",
    status: "active",
    companyId: "comp-ecobank",
    teacherId: "teacher-4",
    notes: "Pan-African treasury townhalls.",
  },
  {
    id: "lrn-19",
    fullName: "Mariam Traoré",
    email: "m.traore@orange-mea.sn",
    englishLevel: "B1",
    planId: "plan-booster",
    daysOffset: -5,
    countryCode: "ML",
    status: "active",
    companyId: "comp-orange-af",
    teacherId: "teacher-3",
    notes: "Payment reminder pending.",
  },
  {
    id: "lrn-20",
    fullName: "Olivier Ndayisenga",
    email: "o.ndayisenga@ecobank-group.tg",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 29,
    countryCode: "RW",
    status: "active",
    companyId: "comp-ecobank",
    teacherId: "teacher-2",
    notes: "Digital banking leadership track.",
  },
  {
    id: "lrn-21",
    fullName: "Pascale Vermeulen",
    email: "p.vermeulen@schneider-el.fr",
    englishLevel: "B2",
    planId: "plan-booster-plus",
    daysOffset: 7,
    countryCode: "BE",
    status: "active",
    companyId: "comp-schneider",
    teacherId: "teacher-5",
    notes: "Brussels EU policy stakeholder meetings.",
  },
  {
    id: "lrn-22",
    fullName: "Rachid Benjelloun",
    email: "r.benjelloun@ocpgroup.ma",
    englishLevel: "A1",
    planId: "plan-booster",
    daysOffset: 21,
    countryCode: "MA",
    status: "active",
    companyId: "comp-ocp",
    teacherId: "teacher-3",
    notes: "Onboarding track A1 foundations.",
  },
  {
    id: "lrn-23",
    fullName: "Sarah Jenkins",
    email: "s.jenkins@siemens-energy.de",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 12,
    countryCode: "US",
    status: "active",
    companyId: "comp-siemens",
    teacherId: "teacher-5",
    notes: "Cross-Atlantic partner workshops.",
  },
  {
    id: "lrn-24",
    fullName: "Sofia Lindholm",
    email: "s.lindholm@siemens-energy.de",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 25,
    countryCode: "SE",
    status: "active",
    companyId: "comp-siemens",
    teacherId: "teacher-6",
    notes: "Keynote rehearsal for industrial AI summit.",
  },
  {
    id: "lrn-25",
    fullName: "Sébastien Girard",
    email: "s.girard@capgemini-eng.fr",
    englishLevel: "B1",
    planId: "plan-booster",
    daysOffset: -8,
    countryCode: "FR",
    status: "paused",
    companyId: "comp-capgemini",
    teacherId: "teacher-3",
    notes: "Rescheduling recurring slot.",
  },
  {
    id: "lrn-26",
    fullName: "Thabo Mbeki-Ndlovu",
    email: "t.ndlovu@mtn-corp.za",
    englishLevel: "B2",
    planId: "plan-booster-plus",
    daysOffset: 16,
    countryCode: "ZA",
    status: "active",
    companyId: "comp-mtn",
    teacherId: "teacher-5",
    notes: "Steady progress toward C1 target.",
  },
  {
    id: "lrn-27",
    fullName: "Tariq Al-Sayed",
    email: "t.alsayed@ocpgroup.ma",
    englishLevel: "B2",
    planId: "plan-cep",
    daysOffset: 13,
    countryCode: "EG",
    status: "active",
    companyId: "comp-ocp",
    teacherId: "teacher-4",
    notes: "Commercial proposal reviews.",
  },
  {
    id: "lrn-28",
    fullName: "Uchechi Eze",
    email: "u.eze@ecobank-group.tg",
    englishLevel: "B1",
    planId: "plan-booster",
    daysOffset: 20,
    countryCode: "NG",
    status: "active",
    companyId: "comp-ecobank",
    teacherId: "teacher-2",
    notes: "Engineering incident debrief practice.",
  },
  {
    id: "lrn-29",
    fullName: "Valérie Rochat",
    email: "v.rochat@schneider-el.fr",
    englishLevel: "C1",
    planId: "plan-booster-plus",
    daysOffset: 8,
    countryCode: "CH",
    status: "active",
    companyId: "comp-schneider",
    teacherId: "teacher-1",
    notes: "Cross-functional roadmap reviews.",
  },
  {
    id: "lrn-30",
    fullName: "Wanjiru Kamau",
    email: "w.kamau@mtn-corp.za",
    englishLevel: "B2",
    planId: "plan-booster",
    daysOffset: 28,
    countryCode: "KE",
    status: "active",
    companyId: "comp-mtn",
    teacherId: "teacher-6",
    notes: "Supply chain operations track.",
  },
  {
    id: "lrn-31",
    fullName: "Yacine Boudjemaa",
    email: "y.boudjemaa@totalenergies-af.ci",
    englishLevel: "B2",
    planId: "plan-booster-plus",
    daysOffset: 5,
    countryCode: "DZ",
    status: "active",
    companyId: "comp-total",
    teacherId: "teacher-1",
    notes: "Quarterly sustainability reporting.",
  },
  {
    id: "lrn-32",
    fullName: "Yao Agbeko",
    email: "yao.agbeko@ecobank-group.tg",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 23,
    countryCode: "TG",
    status: "active",
    companyId: "comp-ecobank",
    teacherId: "teacher-2",
    notes: "Platform reliability leadership.",
  },
  {
    id: "lrn-33",
    fullName: "Willem Van Der Berg",
    email: "w.vanderberg@siemens-energy.de",
    englishLevel: "C1",
    planId: "plan-booster",
    daysOffset: 10,
    countryCode: "NL",
    status: "active",
    companyId: "comp-siemens",
    teacherId: "teacher-4",
    notes: "Vendor contract discussions.",
  },
  {
    id: "lrn-34",
    fullName: "Ximena Vargas",
    email: "x.vargas@bbva-corp.es",
    englishLevel: "B1",
    planId: "plan-booster",
    daysOffset: -1,
    countryCode: "MX",
    status: "churn",
    companyId: "comp-bbva",
    teacherId: "teacher-3",
    notes: "Completed 6-month cohort.",
  },
  {
    id: "lrn-35",
    fullName: "Yael Cohen",
    email: "y.cohen@capgemini-eng.fr",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 19,
    countryCode: "GB",
    status: "active",
    companyId: "comp-capgemini",
    teacherId: "teacher-1",
    notes: "Enterprise architecture workshops.",
  },
  {
    id: "lrn-36",
    fullName: "Yuna Kim",
    email: "y.kim@samsung-sds.kr",
    englishLevel: "B2",
    planId: "plan-booster-plus",
    daysOffset: 3,
    countryCode: "KR",
    status: "active",
    companyId: "comp-samsung",
    teacherId: "teacher-5",
    notes: "Cloud migration client syncs.",
  },
  {
    id: "lrn-37",
    fullName: "Yusuf Demir",
    email: "y.demir@siemens-energy.de",
    englishLevel: "B1",
    planId: "plan-booster",
    daysOffset: 14,
    countryCode: "DE",
    status: "paused",
    companyId: "comp-siemens",
    teacherId: "teacher-2",
    notes: "Temporarily paused during field deployment.",
  },
  {
    id: "lrn-38",
    fullName: "Zainab Touré",
    email: "z.toure@orange-mea.sn",
    englishLevel: "A2",
    planId: "plan-booster",
    daysOffset: 22,
    countryCode: "SN",
    status: "active",
    companyId: "comp-orange-af",
    teacherId: "teacher-3",
    notes: "Building confidence in 1-on-1 speaking.",
  },
  {
    id: "lrn-39",
    fullName: "Zoltan Kovács",
    email: "z.kovacs@siemens-energy.de",
    englishLevel: "B2",
    planId: "plan-booster-plus",
    daysOffset: 6,
    countryCode: "CA",
    status: "churn",
    companyId: "comp-siemens",
    teacherId: "teacher-4",
    notes: "Department budget reallocation.",
  },
  {
    id: "lrn-40",
    fullName: "Zoé Bernard",
    email: "z.bernard@schneider-el.fr",
    englishLevel: "C1",
    planId: "plan-cep",
    daysOffset: 27,
    countryCode: "FR",
    status: "active",
    companyId: "comp-schneider",
    teacherId: "teacher-6",
    notes: "Executive board readiness.",
  },
];

export interface MockStore {
  learners: LearnerDetail[];
  plans: Plan[];
  companies: Company[];
  teachers: Teacher[];
  actionReports: ActionReport[];
  financeOperations: FinanceOperationEntry[];
  teacherActionRates: TeacherActionRate[];
  attendanceSessions: LiveSessionAttendance[];
  classes: SchoolClass[];
  checkins: LearnerCheckin[];
}

export function createSeedStore(referenceDate: Date = new Date()): MockStore {
  const todayStr = getTodayIsoInParis(referenceDate);
  const todayDate = new Date(`${todayStr}T00:00:00Z`);

  const planById = new Map(SEED_PLANS.map((p) => [p.id, p]));
  const companyById = new Map(SEED_COMPANIES.map((c) => [c.id, c]));
  const teacherById = new Map(SEED_TEACHERS.map((t) => [t.id, t]));

  const learners: LearnerDetail[] = LEARNER_SEED_DATA.map((item, idx) => {
    const plan = planById.get(item.planId) ?? SEED_PLANS[0];
    const company = companyById.get(item.companyId) ?? null;
    const teacher = teacherById.get(item.teacherId) ?? null;

    const renewalDateObj = addDays(todayDate, item.daysOffset);
    const renewalDate = formatISO(renewalDateObj, { representation: "date" });
    const startDateObj = addDays(renewalDateObj, -30);
    const startDate = formatISO(startDateObj, {
      representation: "date",
    });
    // Spread initial enrollments across 2026 (including March-December) for Finance history
    const enrolledOffsetDays = 15 + ((idx * 7) % 270);
    const enrolledAt = formatISO(addDays(todayDate, -enrolledOffsetDays), {
      representation: "date",
    });
    const createdAt = `${enrolledAt}T09:00:00.000Z`;
    const updatedAt = `${todayStr}T08:00:00.000Z`;

    const isSameMonthAsStart = enrolledAt.slice(0, 7) === startDate.slice(0, 7);

    // Seed 3 learners with realistic 2-installment balances due
    const isInstallmentSeed =
      item.id === "lrn-11" || item.id === "lrn-16" || item.id === "lrn-21";
    const firstInstallmentPaid = isInstallmentSeed
      ? Math.round(plan.priceAmount * 0.5)
      : plan.priceAmount;
    const remainingInstallment = isInstallmentSeed
      ? plan.priceAmount - firstInstallmentPaid
      : 0;
    const installmentDueDate = isInstallmentSeed
      ? formatISO(
          addDays(
            todayDate,
            item.id === "lrn-11" ? 5 : item.id === "lrn-16" ? 14 : -1
          ),
          { representation: "date" }
        )
      : null;

    const currentSub: Subscription = {
      id: `sub-${item.id}-1`,
      learnerId: item.id,
      planId: plan.id,
      planName: plan.name,
      planSlug: plan.slug,
      amountFcfa: firstInstallmentPaid,
      paymentMode: isInstallmentSeed ? "installment" : "full",
      paidAmountFcfa: firstInstallmentPaid,
      remainingAmountFcfa: remainingInstallment,
      secondPaymentDueDate: installmentDueDate,
      isSettled: !isInstallmentSeed,
      kind: isSameMonthAsStart ? "enrollment" : "renewal",
      billingDays: plan.billingPeriodDays,
      startDate,
      renewalDate,
      status:
        item.status === "churn"
          ? item.daysOffset < 0
            ? "expired"
            : "cancelled"
          : item.status === "paused"
            ? "paused"
            : "active",
      createdAt: `${startDate}T09:00:00.000Z`,
    };

    const subscriptions: Subscription[] = [currentSub];
    if (!isSameMonthAsStart) {
      const initialRenewalDate = formatISO(
        addDays(new Date(`${enrolledAt}T00:00:00Z`), plan.billingPeriodDays),
        { representation: "date" }
      );
      subscriptions.push({
        id: `sub-${item.id}-0`,
        learnerId: item.id,
        planId: plan.id,
        planName: plan.name,
        planSlug: plan.slug,
        amountFcfa: plan.priceAmount,
        paymentMode: "full",
        paidAmountFcfa: plan.priceAmount,
        remainingAmountFcfa: 0,
        secondPaymentDueDate: null,
        isSettled: true,
        kind: "enrollment",
        billingDays: plan.billingPeriodDays,
        startDate: enrolledAt,
        renewalDate: initialRenewalDate,
        status: "expired",
        createdAt,
      });
    }

    const events: LearnerEvent[] = [
      {
        id: `evt-${item.id}-1`,
        learnerId: item.id,
        type: "plan_change",
        fromValue: null,
        toValue: plan.name,
        actorName: "Hannah Richter",
        createdAt,
      },
    ];

    if (item.notes) {
      events.unshift({
        id: `evt-${item.id}-2`,
        learnerId: item.id,
        type: "note",
        fromValue: null,
        toValue: item.notes,
        actorName: teacher?.fullName ?? "Hannah Richter",
        createdAt: updatedAt,
      });
    }

    const nextPaymentType: "completion" | "renewal" =
      remainingInstallment > 0 && installmentDueDate ? "completion" : "renewal";
    const nextPaymentDate =
      nextPaymentType === "completion" && installmentDueDate
        ? installmentDueDate
        : renewalDate;

    return {
      id: item.id,
      profileId: null,
      fullName: item.fullName,
      email: item.email,
      companyId: company?.id ?? null,
      companyName: company?.name ?? null,
      countryCode: item.countryCode,
      englishLevel: item.englishLevel,
      status: item.status,
      teacherId: teacher?.id ?? null,
      teacherName: teacher?.fullName ?? null,
      planId: plan.id,
      planSlug: plan.slug,
      planName: plan.name,
      renewalDate,
      nextPaymentDate,
      nextPaymentType,
      daysLeft: item.daysOffset,
      pendingCompletionFcfa: remainingInstallment,
      pendingCompletionDueDate: installmentDueDate,
      enrolledAt,
      notes: item.notes,
      createdAt,
      updatedAt,
      subscriptions,
      events,
    };
  });

  return {
    learners,
    plans: [...SEED_PLANS],
    companies: [...SEED_COMPANIES],
    teachers: [...SEED_TEACHERS],
    actionReports: [],
    financeOperations: [],
    teacherActionRates: [],
    attendanceSessions: [],
    classes: [],
    checkins: [],
  };
}
