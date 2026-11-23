# FinFolio database design

These IT214 coursework artifacts show how the team took the project from scope and use cases through conceptual design, relational modeling, normalization, and SQL analysis.

| Stage | Artifacts |
| --- | --- |
| Requirements and use cases | [Project proposal](Project_Proposal.docx) |
| Conceptual design | [Final ER diagram (PDF)](diagrams/Project_ERD_Final.pdf) · [Editable Dia file](diagrams/Project_ERD_Final.dia) |
| Relational design | [Final relational model (PDF)](diagrams/Project_Relational_Final.pdf) · [Editable Dia file](diagrams/Project_Relational_Final.dia) |
| Design iterations | [Early ER diagram (PDF)](drafts/Project_ERD.pdf) · [Dia file](drafts/Project_ERD.dia) · [Early relational model (PDF)](drafts/PROJECT_RELATIONAL.pdf) · [Dia file](drafts/PROJECT_RELATIONAL.dia) |
| Normalization | [Minimal functional dependencies and BCNF proof](Normalization_Proof.pdf) |
| Schema and seed data | [Coursework DDL (SQL)](PROJECT_DDL.sql) · [DDL document](DDL_Scripts.docx) · [Anonymized seed document](INSERT_Data_final.docx) |
| Query design | [Fifteen original SQL queries](SQLQuery.pdf) · [Runnable analysis](../../db/analysis.sql) |

The original DDL and query report record the coursework submission. For a runnable database, use [`db/init.sql`](../../db/init.sql), which creates the referenced fixed-deposit table before transactions, quotes the transaction table name to match the application, and allows regular transactions without a fixed deposit. The seed document retains the submission’s ordering. The runnable seed inserts parent records first to satisfy foreign keys.

The original query report includes examples whose headings describe a broader business question than the SQL answers. The executable walkthrough shows three concrete analyses, including latest prices per security and watchlist membership across all of a user's accounts.

The public proposal omits student IDs and the contact number. The sample data uses synthetic contacts and placeholder passwords.
