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

The original DDL and query report record the coursework submission. The runnable database now lives in [`db/initdb/`](../../db/initdb/): a redesigned schema that keeps these entities but enforces the ledger, role and order rules in PostgreSQL itself, plus a generated seed that inserts parent records before their children. [DATABASE.md](../DATABASE.md) lists each change from this coursework model and the reason for it.

The original query report includes examples whose headings describe a broader business question than the SQL answers. The runnable [analysis](../../db/analysis.sql) answers five concrete questions, such as portfolio valuation at the latest quote and watchlist users who have never placed an order.

The public proposal omits student IDs and the contact number. The sample data uses synthetic contacts and placeholder passwords.
