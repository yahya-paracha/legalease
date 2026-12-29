import { createAdminClient } from "../lib/db/admin";
import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const db = createAdminClient();
if (!db) {
  console.error("Missing DATABASE_URL. Run `docker compose up -d postgres` and set DATABASE_URL in .env.local.");
  process.exit(1);
}
const supabase = db;

const COMMON_PASSWORD = "Password123!";

interface LawyerData {
  full_name: string;
  email: string;
  phone: string;
  city: string;
  area: string;
  professional_title: string;
  bar_council: string;
  license_number: string;
  primary_specialization: string;
  specializations: string[];
  years_of_experience: number;
  consultation_fee: number;
  consultation_duration: number;
  office_address: string;
  bio: string;
  rating: number;
  review_count: number;
}

const ADMIN = {
  full_name: "Platform Administrator",
  email: "admin@legalease.pk",
  role: "admin",
  city: "Islamabad",
};

const LAWYERS: LawyerData[] = [
  {
    full_name: "Adv. Amara Rahman",
    email: "amara.rahman@legalease.pk",
    phone: "03001234567",
    city: "Karachi",
    area: "Clifton",
    professional_title: "Senior Partner, Family & Property Law",
    bar_council: "Sindh Bar Council",
    license_number: "SBC-2010-8472",
    primary_specialization: "Family Law",
    specializations: ["Family Law", "Property & Real Estate", "Khula & Custody", "Inheritance"],
    years_of_experience: 14,
    consultation_fee: 4500,
    consultation_duration: 60,
    office_address: "Suite 402, Executive Heights, Clifton Block 5, Karachi",
    bio: "Amara has spent over 14 years helping families navigate matrimonial disputes, Khula, child custody, and property inheritance under Muslim Family Laws.",
    rating: 4.95,
    review_count: 187,
  },
  {
    full_name: "Adv. Fatima Naqvi",
    email: "fatima.naqvi@legalease.pk",
    phone: "03331234567",
    city: "Islamabad",
    area: "F-7",
    professional_title: "Advocate High Court, IP & Tech Law",
    bar_council: "Islamabad Bar Council",
    license_number: "IBC-2012-6120",
    primary_specialization: "Intellectual Property",
    specializations: ["Intellectual Property", "Tech Law", "PECA Cybercrime", "Corporate Advisory"],
    years_of_experience: 12,
    consultation_fee: 5000,
    consultation_duration: 60,
    office_address: "Plot 18, College Road, Markaz F-7, Islamabad",
    bio: "Fatima advises tech founders, SaaS companies, and brands on trademark registration, copyright litigation, software licensing, and PECA cyber harassment defenses.",
    rating: 5.0,
    review_count: 96,
  },
  {
    full_name: "Adv. Danish Siddiqui",
    email: "danish.siddiqui@legalease.pk",
    phone: "03211234567",
    city: "Lahore",
    area: "Gulberg",
    professional_title: "Senior Counsel, Corporate & Taxation",
    bar_council: "Punjab Bar Council",
    license_number: "PBC-2015-3918",
    primary_specialization: "Taxation Law",
    specializations: ["Corporate & Taxation", "FBR Active Taxpayer Appeals", "Income Tax & Sales Tax", "Commercial Contracts"],
    years_of_experience: 11,
    consultation_fee: 4000,
    consultation_duration: 60,
    office_address: "Office 12, Liberty Square, Gulberg III, Lahore",
    bio: "Danish represents corporate entities and high-net-worth individuals in corporate restructuring, FBR tax audits, tribunal appeals, and commercial contracts.",
    rating: 4.88,
    review_count: 142,
  },
  {
    full_name: "Adv. Usman Tariq",
    email: "usman.tariq@legalease.pk",
    phone: "03451234567",
    city: "Rawalpindi",
    area: "Saddar",
    professional_title: "Advocate High Court, Criminal Defense",
    bar_council: "Punjab Bar Council",
    license_number: "PBC-2011-5521",
    primary_specialization: "Criminal Defense",
    specializations: ["Criminal Defense", "Pre-Arrest Bail (CrPC 498)", "Post-Arrest Bail (CrPC 497)", "FIR Quashment"],
    years_of_experience: 15,
    consultation_fee: 4500,
    consultation_duration: 60,
    office_address: "Chamber 22, District Courts Complex, Rawalpindi",
    bio: "Seasoned criminal trial advocate handling high-stakes criminal investigations, FIR registration under 22-A/22-B CrPC, police remand limits, and protective bail petitions.",
    rating: 4.92,
    review_count: 210,
  },
  {
    full_name: "Adv. Zara Imran",
    email: "zara.imran@legalease.pk",
    phone: "03121234567",
    city: "Karachi",
    area: "DHA Phase 5",
    professional_title: "Advocate High Court, Civil Litigation & Tenancy",
    bar_council: "Sindh Bar Council",
    license_number: "SBC-2016-4319",
    primary_specialization: "Civil Litigation",
    specializations: ["Civil Litigation", "Tenancy & Rented Property", "Contract Enforcement", "Consumer Rights"],
    years_of_experience: 8,
    consultation_fee: 3000,
    consultation_duration: 60,
    office_address: "Suite 101, Business Avenue, DHA Phase 5 Commercial, Karachi",
    bio: "Zara specializes in rent disputes under the Sindh Rented Premises Ordinance, tenant evictions, property declarations, and breach of contract disputes.",
    rating: 4.85,
    review_count: 78,
  },
  {
    full_name: "Adv. Omer Sheikh",
    email: "omer.sheikh@legalease.pk",
    phone: "03011234567",
    city: "Lahore",
    area: "Mall Road",
    professional_title: "Advocate High Court, Customs & Corporate",
    bar_council: "Punjab Bar Council",
    license_number: "PBC-2009-7812",
    primary_specialization: "Customs & Trade",
    specializations: ["Customs & Corporate", "Import/Export Regulations", "Banking Law", "Commercial Arbitration"],
    years_of_experience: 16,
    consultation_fee: 5500,
    consultation_duration: 60,
    office_address: "Chamber 405, Alfalah Building, The Mall, Lahore",
    bio: "Senior customs and trade counsel representing importers, multinational corporations, and shipping lines before Customs Appellate Tribunals and the High Court.",
    rating: 4.94,
    review_count: 165,
  },
];

const CITIZENS = [
  {
    full_name: "Ali Raza Khan",
    email: "citizen.ali@legalease.pk",
    city: "Karachi",
    phone: "03009876541",
  },
  {
    full_name: "Fatima Noor",
    email: "citizen.fatima@legalease.pk",
    city: "Lahore",
    phone: "03219876542",
  },
  {
    full_name: "Bilal Ahmed",
    email: "citizen.bilal@legalease.pk",
    city: "Islamabad",
    phone: "03339876543",
  },
  {
    full_name: "Zamin Raza",
    email: "zamindowork@gmail.com",
    city: "Karachi",
    phone: "03459876544",
  },
];

async function getOrCreateUser(email: string, fullName: string, role: string) {
  // Check if user already exists
  const { data: usersData, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;

  let existing = usersData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  if (existing) {
    console.log(`User ${email} exists (${existing.id}). Updating password & metadata...`);
    const { data: updated, error: updErr } = await supabase.auth.admin.updateUserById(existing.id, {
      password: COMMON_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });
    if (updErr || !updated.user) throw updErr ?? new Error("Failed to update user");
    return updated.user;
  } else {
    console.log(`Creating new user ${email}...`);
    const { data: created, error: crtErr } = await supabase.auth.admin.createUser({
      email,
      password: COMMON_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });
    if (crtErr || !created.user) throw crtErr ?? new Error("Failed to create user");
    return created.user;
  }
}

async function main() {
  console.log("==========================================================");
  console.log("LegalEase Pakistan: Seeding All Verified Test Accounts");
  console.log("Common Password: Password123!");
  console.log("==========================================================");

  // 1. Seed Super Admin
  console.log("\n[1/3] Seeding Super Admin...");
  const adminUser = await getOrCreateUser(ADMIN.email, ADMIN.full_name, "admin");
  await supabase.from("profiles").upsert(
    {
      id: adminUser.id,
      role: "admin",
      full_name: ADMIN.full_name,
      email: ADMIN.email,
      city: ADMIN.city,
      is_active: true,
    },
    { onConflict: "id" }
  );
  console.log(`✓ Super Admin seeded: ${ADMIN.email}`);

  // 2. Seed Verified Advocates / Lawyers
  console.log("\n[2/3] Seeding 6 Verified Advocates...");
  for (const lawyer of LAWYERS) {
    const lUser = await getOrCreateUser(lawyer.email, lawyer.full_name, "lawyer");

    // Upsert Profile
    await supabase.from("profiles").upsert(
      {
        id: lUser.id,
        role: "lawyer",
        full_name: lawyer.full_name,
        email: lawyer.email,
        phone: lawyer.phone,
        city: lawyer.city,
        area: lawyer.area,
        is_active: true,
      },
      { onConflict: "id" }
    );

    // Upsert Lawyer Profile
    const { error: lpErr } = await supabase.from("lawyer_profiles").upsert(
      {
        id: lUser.id,
        professional_title: lawyer.professional_title,
        bar_council_name: lawyer.bar_council,
        bar_council_number: lawyer.license_number,
        primary_specialization: lawyer.primary_specialization,
        specializations: lawyer.specializations,
        years_of_experience: lawyer.years_of_experience,
        consultation_fee: lawyer.consultation_fee,
        consultation_duration: lawyer.consultation_duration,
        office_address: lawyer.office_address,
        city: lawyer.city,
        area: lawyer.area,
        bio: lawyer.bio,
        verification_status: "verified",
        is_published: true,
        offers_video: true,
        offers_in_person: true,
        offers_phone: true,
        rating: lawyer.rating,
        review_count: lawyer.review_count,
      },
      { onConflict: "id" }
    );

    if (lpErr) {
      console.error(`Error saving lawyer profile for ${lawyer.full_name}:`, lpErr);
    } else {
      console.log(`✓ Lawyer seeded & verified: ${lawyer.full_name} (${lawyer.email})`);
    }

    // Upsert Availability Monday - Saturday (09:00 - 18:00)
    for (let day = 1; day <= 6; day++) {
      await supabase.from("lawyer_availability").upsert(
        {
          lawyer_id: lUser.id,
          day_of_week: day,
          start_time: "09:00:00",
          end_time: "18:00:00",
          slot_duration: 60,
          is_available: true,
        },
        { onConflict: "lawyer_id,day_of_week" }
      );
    }
  }

  // 3. Seed Citizens
  console.log("\n[3/3] Seeding Citizens...");
  for (const citizen of CITIZENS) {
    const cUser = await getOrCreateUser(citizen.email, citizen.full_name, "citizen");
    await supabase.from("profiles").upsert(
      {
        id: cUser.id,
        role: "citizen",
        full_name: citizen.full_name,
        email: citizen.email,
        phone: citizen.phone,
        city: citizen.city,
        is_active: true,
      },
      { onConflict: "id" }
    );
    console.log(`✓ Citizen seeded: ${citizen.full_name} (${citizen.email})`);
  }

  console.log("\n==========================================================");
  console.log("All accounts successfully seeded into PostgreSQL!");
  console.log("All passwords set to: Password123!");
  console.log("==========================================================");
  await supabase.pool.end();
}

main().catch((err) => {
  console.error("Fatal error seeding accounts:", err);
  process.exit(1);
});
