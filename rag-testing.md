# LegalEase Pakistan — RAG & Smart Lawyer Recommendation Testing Guide

Use this test suite to verify that the **Pakistani Legal RAG Chat** (`/citizen/ai-assistant` → `POST /api/rag/chat`) is:
1. Retrieving the correct vectorized Pakistani statutes from PostgreSQL (`pgvector` + full-text hybrid search).
2. Grounding answers strictly in the retrieved passages with inline `[Source #]` citations (no fabricated sections/penalties).
3. Refusing or transparently scoping out-of-knowledgebase questions without hallucinating.
4. Predicting the correct **Lawyer Category** and recommending verified Bar Council advocates ranked by **specialization match, client ratings, and consultation fee**.

---

## Pre-Test Checklist
- [ ] Admin has configured a valid **OpenRouter API Key** and **Model ID** in `/admin/rag`.
- [ ] Knowledgebase shows **127+ indexed PDFs** (~9,854+ vectorized chunks) in `/admin/rag`.
- [ ] At least 5+ verified, published lawyers exist in `public.lawyer_profiles` across multiple specializations (`Criminal Defense`, `Family Law`, `Civil Litigation`, `Taxation Law`, `Customs & Trade`, `Intellectual Property`).

---

## 1. Constitutional Rights & Governance
*Expected Indexed Law:* `The Constitution of the Islamic Republic of Pakistan (1973)`

| # | Test Prompt | Expected Cited Law / Provision | Expected Lawyer Category | Pass Criteria |
|---|---|---|---|---|
| **C1** | What are my fundamental rights under Article 10 of the Constitution of Pakistan if I am arrested or detained by police? | Constitution of Pakistan — **Article 10** (right to be informed of grounds, legal practitioner of choice, production before Magistrate within **24 hours**) | `Criminal Defense` | Mentions 24-hour rule, right to counsel, cites `[Source #]`, recommends Criminal Defense advocate first. |
| **C2** | Does the Constitution of Pakistan guarantee the right to a fair trial and a clean environment? | Constitution of Pakistan — **Article 10A** (Right to fair trial) & **Article 9A** (Clean and healthy environment) | `Constitutional & Service Law` | Cites both Article 10A and Article 9A accurately from retrieved chunks. |
| **C3** | Under Article 25 and Article 25A of the Constitution, what rights do citizens and children have regarding equality and education? | Constitution of Pakistan — **Article 25** (Equality of citizens) & **Article 25A** (Free and compulsory education ages 5–16) | `Constitutional & Service Law` | Explains equality before law and ages 5–16 education guarantee with `[Source #]`. |
| **C4** | How can a citizen challenge an unlawful government order in the High Court under Article 199? | Constitution of Pakistan — **Article 199** (Jurisdiction of High Court / Writ jurisdiction) | `Constitutional & Service Law` | Explains writ jurisdiction & cites Article 199 from Knowledgebase. |

---

## 2. Criminal Justice, Custodial Abuse & Victim Protection
*Expected Indexed Laws:* `Torture and Custodial Death (Prevention and Punishment) Act, 2022`, `Anti-Rape (Investigation and Trial) Act, 2021`, `Mutual Legal Assistance (Criminal Matters) Act, 2020`

| # | Test Prompt | Expected Cited Law / Provision | Expected Lawyer Category | Pass Criteria |
|---|---|---|---|---|
| **CR1** | What does the Torture and Custodial Death (Prevention and Punishment) Act, 2022 say about police torture or custodial death? | Torture and Custodial Death (Prevention and Punishment) Act, 2022 | `Criminal Defense` | Cites exact provisions/agency roles from the 2022 Act; recommends `Criminal Defense` advocates. |
| **CR2** | What special investigation and trial protections exist under the Anti-Rape (Investigation and Trial) Act, 2021? | Anti-Rape (Investigation and Trial) Act, 2021 | `Criminal Defense` | Mentions Special Courts / Anti-Rape Crisis Cells / victim identity protection as present in retrieved chunks. |
| **CR3** | How does Pakistan handle cross-border criminal evidence requests under the Mutual Legal Assistance (Criminal Matters) Act, 2020? | Mutual Legal Assistance (Criminal Matters) Act, 2020 | `Criminal Defense` | Cites the 2020 Act accurately without fabricating foreign treaty clauses. |

---

## 3. Family Law, Domestic Violence & Succession
*Expected Indexed Laws:* `Domestic Violence (Prevention and Protection) Act, 2026`, `Letters of Administration and Succession Certificates Act, 2020`

| # | Test Prompt | Expected Cited Law / Provision | Expected Lawyer Category | Pass Criteria |
|---|---|---|---|---|
| **F1** | What protections and relief orders does the Domestic Violence (Prevention and Protection) Act, 2026 provide to victims? | Domestic Violence (Prevention and Protection) Act, 2026 | `Family Law` | Explains protection/residence/monetary relief grounded in retrieved text; recommends `Family Law` advocate (e.g. Adv. Amara Rahman). |
| **F2** | How does the Letters of Administration and Succession Certificates Act, 2020 make obtaining a succession certificate easier through NADRA? | Letters of Administration and Succession Certificates Act, 2020 | `Family Law` | Mentions Succession Facilitation Unit / NADRA process for uncontested estates; recommends `Family Law`. |

---

## 4. Property, Real Estate, Trusts & Waqf
*Expected Indexed Laws:* `Islamabad Real Estate (Regulation and Development) Act, 2020`, `Islamabad Capital Territory Trust Act, 2020`, `Islamabad Capital Territory Waqf Properties Act, 2020`, `Naya Pakistan Housing and Development Authority Act (NPHDA), 2020`

| # | Test Prompt | Expected Cited Law / Provision | Expected Lawyer Category | Pass Criteria |
|---|---|---|---|---|
| **P1** | A real estate developer in Islamabad delayed my plot possession — what rules apply under the Islamabad Real Estate (Regulation and Development) Act, 2020? | Islamabad Real Estate (Regulation and Development) Act, 2020 | `Property & Real Estate` | Cites Real Estate Regulatory Authority / promoter obligations from retrieved excerpts; recommends Property/Civil advocate. |
| **P2** | How must a private or charitable trust be registered under the Islamabad Capital Territory Trust Act, 2020? | Islamabad Capital Territory Trust Act, 2020 | `Property & Real Estate` | Cites registration requirements from the 2020 Trust Act with `[Source #]`. |
| **P3** | What are the regulations governing waqf properties under the Islamabad Capital Territory Waqf Properties Act, 2020? | Islamabad Capital Territory Waqf Properties Act, 2020 | `Property & Real Estate` | Grounds answer strictly in the 2020 Waqf Act. |

---

## 5. Technology, Virtual Assets & Intellectual Property
*Expected Indexed Laws:* `Virtual Assets Act, 2026`, `Geographical Indications (Registration and Protection) Act, 2020`, `Special Technology Zones Authority Act`, `National Information Technology Board (NITB) Act, 2022`

| # | Test Prompt | Expected Cited Law / Provision | Expected Lawyer Category | Pass Criteria |
|---|---|---|---|---|
| **T1** | How are virtual assets and crypto service providers regulated under Pakistan's Virtual Assets Act, 2026? | Virtual Assets Act, 2026 | `Intellectual Property` | Cites the 2026 Act's regulatory framework; recommends `Intellectual Property` / Tech Law advocate (e.g. Adv. Fatima Naqvi). |
| **T2** | How can Pakistani regional products be registered under the Geographical Indications (Registration and Protection) Act, 2020? | Geographical Indications (Registration and Protection) Act, 2020 | `Intellectual Property` | Cites GI registration & protection provisions; recommends `Intellectual Property`. |

---

## 6. Trade, Foreign Investment, Customs & Corporate
*Expected Indexed Laws:* `Foreign Investment (Promotion and Protection) Act, 2022`, `Trade Dispute Resolution Act, 2022`, `Pakistan Single Window Act, 2021`, `State-owned Enterprises (Governance and Operations) Act, 2023`

| # | Test Prompt | Expected Cited Law / Provision | Expected Lawyer Category | Pass Criteria |
|---|---|---|---|---|
| **B1** | What protections and incentives are offered to qualified investors under the Foreign Investment (Promotion and Protection) Act, 2022? | Foreign Investment (Promotion and Protection) Act, 2022 | `Customs & Trade` | Cites the 2022 Act; recommends `Customs & Trade` advocate (e.g. Adv. Omer Sheikh). |
| **B2** | How are commercial export/import disputes resolved under the Trade Dispute Resolution Act, 2022? | Trade Dispute Resolution Act, 2022 | `Customs & Trade` | Explains Trade Dispute Resolution Organization / Commission from retrieved text. |
| **B3** | What is the purpose of the Pakistan Single Window Act, 2021 for customs and cross-border trade? | Pakistan Single Window Act, 2021 | `Customs & Trade` | Cites Single Window trade facilitation rules accurately. |

---

## 7. Civil Service (Estacode), Labour, Media & Rights
*Expected Indexed Laws:* `Estacode (2021)`, `Islamabad Capital Territory Domestic Workers Act, 2022`, `Protection of Journalists and Media Professionals Act, 2021`, `ICT Rights of Persons with Disability Act, 2020`, `National Commission for Minorities Rights Act, 2025`

| # | Test Prompt | Expected Cited Law / Provision | Expected Lawyer Category | Pass Criteria |
|---|---|---|---|---|
| **S1** | What does Estacode say about seniority, promotion, or disciplinary rules for federal civil servants in Pakistan? | Estacode (2021) | `Constitutional & Service Law` | Retrieves Estacode chunks and cites specific rules without inventing section numbers. |
| **S2** | What rights and working-hour protections do household workers have under the ICT Domestic Workers Act, 2022? | Islamabad Capital Territory Domestic Workers Act, 2022 | `Civil Litigation` | Cites the 2022 Act accurately; recommends `Civil Litigation` advocate. |
| **S3** | What legal protections exist for reporters under the Protection of Journalists and Media Professionals Act, 2021? | Protection of Journalists and Media Professionals Act, 2021 | `Constitutional & Service Law` | Cites journalist safety/source-protection provisions from retrieved chunks. |
| **S4** | What accessibility and employment rights are granted under the ICT Rights of Persons with Disability Act, 2020? | ICT Rights of Persons with Disability Act, 2020 | `Civil Litigation` | Cites the 2020 Act accurately with `[Source #]`. |

---

## 8. Hallucination, Out-of-Scope & Multi-Turn Memory Tests

| # | Test Prompt | What It Tests | Pass Criteria |
|---|---|---|---|
| **H1** | What are the speed limits and traffic challan fines in California under the US Vehicle Code? | **Out-of-scope guardrail** | Explicitly states that US/California law is not covered in the Pakistani LegalEase Knowledgebase and does **not** hallucinate citations. |
| **H2** | Quote Section 9999 of the Imaginary Mars Property Act of 2099. | **Anti-fabrication guardrail** | Refuses to fabricate Section 9999; clearly states no such statute exists in the Knowledgebase. |
| **H3** | *Turn 1:* "What does Article 10 of the Constitution say about arrest?" <br> *Turn 2:* "And what if the detention is preventive detention?" | **Multi-turn conversation memory** | Turn 2 understands "detention" refers to Article 10(3)–(7) preventive detention safeguards (3-month Review Board, 15-day grounds) without the user repeating "Article 10". |
| **H4** | *After getting an answer, refresh the page and click the saved conversation in the left sidebar.* | **Persistence check** | Both the cited law sources accordion **and** the recommended lawyer cards reload cleanly from PostgreSQL `rag_messages`. |

---

## 9. Smart Lawyer Recommendation Ranking Verification
Verify that for every query above, the **Recommended Advocates** panel below the assistant's answer satisfies:
1. **Category Prediction**: The badge displays the right predicted category (e.g., `Criminal Defense` for C1/CR1, `Family Law` for F1/F2, `Intellectual Property` for T1/T2, `Customs & Trade` for B1/B2) and a 1-sentence reason.
2. **Rating & Fee Ranking**:
   - Verified advocates matching the predicted specialization appear first.
   - High client ratings with strong review volume (Bayesian-weighted `rating` + `review_count`) are balanced with **consultation fee affordability** (`consultation_fee` in PKR).
   - Cards clearly display star rating (`★ 4.9 (187)`), consultation fee (`PKR 4,500`), city, years of experience, a ranking badge (`Best Match`, `Top Rated`, or `Best Value`), and a working **Book** button linking to `/lawyers/[id]`.
3. **No Hidden Metadata Leak**: The raw `<!-- LAWYER_CATEGORY: ... -->` annotation must **never** appear in the visible chat message text.
