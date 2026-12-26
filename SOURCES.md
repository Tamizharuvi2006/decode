# Research and reference data

Sources were reviewed on 2026-12-26. The supplied assignment text is the project requirements. The earlier direct HTTP 401 was an environment access limitation. No further access attempt is needed.

## CIN structure and listing

- Rule. A CIN has 21 characters in the order listing, industry (5 digits), state (2 letters), incorporation year (4 digits), ownership (3 letters), ROC registration number (6 digits). L means listed and U means unlisted.
- [Annual Survey of Industries, ASI Schedule](https://des.delhi.gov.in/sites/default/files/DES/generic_multiple_files/asi_instruction_manual_1.pdf#page=24), section 3.3.3, printed pp. 21–22. This is an official government survey instruction, and describes the segments and examples.
- [FIU-IND, User Manual – FINGate 2.0 – Reports, v1.4](https://www.fiuindia.gov.in/pdfs/quicklinks/User_Manual_Reports_FINGate_Portal.pdf#page=70), validation rules for Unique Company ID Number, pp. 70–71. Corroborates the pattern and listing indicators. It describes reporting input, not a guarantee of registration.
- [MCA SPICe+ and linked filings](https://mca.gov.in/content/mca/global/en/help-faq/faqs/company-services/incorporation.html), FAQ 11. The primary five-digit NIC selected during incorporation forms part of the CIN. This does not establish a single historical NIC version.
- Registration number is stored as six digits, including leading zeros. No verified universal rule was found for a nonzero value, ROC-specific ranges or a checksum. The engine does not invent one.
- Year is the incorporation year. A year after the current UTC year is rejected as a calendar consistency check. Year 0000 is rejected because the civil calendar has no year zero. No minimum historical cutoff is imposed. These are application consistency checks, not a claim of a published MCA year-range rule.

## State and jurisdiction codes

- Reference labels. [MCA Monthly Information Bulletin, January 2023](https://www.mca.gov.in/bin/dms/getdocument?mds=txTYdsRdDC%252BtNEfohyF1SQ%253D%253D&type=open#page=23), Table 17, List of State Abbreviations. The map copies the bulletin's 37 abbreviations and names. The table is a reference list, not proof that every abbreviation is assigned in a CIN. The decoded state name is a local abbreviation label.
- [MCA Monthly Newsletter, June 2014](https://www.mca.gov.in/Ministry/pdf/Monthly_Newsletter_June_2014.pdf#page=2), “Change in CIN for Companies located in Telangana,” documents AP changing to TG for affected companies. [MCA AP-to-TG list](https://www.mca.gov.in/Ministry/pdf/AP_to_TG.pdf#page=1), p. 1, shows old and new CINs. The later bulletin uses TS for Telangana. Both TG and TS are retained without rewriting input.
- [MCA Directors Defaulters List](https://www.mca.gov.in/LLP/dca/Defaulters_List/DIRLIST13_02400000_02700000.pdf#page=76), p. 76, includes an OR CIN. The [Bureau of Energy Efficiency Form IV register](https://beeindia.gov.in/WriteReadData/RTF1984/FORM%20IV%20S%20MOHANTA%20AEA%200209.pdf#page=2), item 8, shows OR alongside an Odisha address. OR is retained for older CIN usage and OD is the bulletin's Odisha label. These examples do not establish a universal migration rule. TS is in the bulletin and TG is explicitly documented in the 2014 CIN change.
- Coverage is incomplete for historical jurisdictions and migrations. Unknown two-letter codes produce warnings. The map does not infer the current registered office.

## Company type

- Rule and mapping. ASI Schedule section 3.3.3, printed p. 22, lists GOI, SGC, PLC, PTC, FLC, FTC, ULL, ULT, GAP, GAT and NPL. FIU-IND manual pp. 70–71 corroborates most labels and describes NPL as a not-for-profit license company. Both sources use older terminology in places.
- [NCLT Mumbai Bench V, C.P.(CAA)/308/MB/2023](https://efiling.nclt.gov.in/nclt/public/order_view.php?path=L0VmaWxlX0RvY3VtZW50L25jbHRkb2MvY2FzZWRvYy8yNzA5MTM4MjEyNDkyMDIzLzA0L09yZGVyLUNoYWxsZW5nZS8wNF9vcmRlci1DaGFsbGVuZ2VfMDA0XzE3MTEwMDYwNzIxMjc3MjI0NjExNjVmYmUxNzg1NWJjMi5wZGY%3D#page=2), p. 2, describes an OPC and shows an OPC CIN.
- FLC has conflicting descriptions in ASI and FIU-IND. The engine returns its code with a null description and a warning for confirmation. FTC uses the FIU-IND subsidiary description. The list is not exhaustive. Unknown codes produce warnings. [MCA Section 25 company list](https://www.mca.gov.in/MCA21/dca/RegulatoryRep/pdf/Section25_Companies.pdf#page=185), p. 185, illustrates NPL usage.

## Industry reference

- [MoSPI National Industrial Classification 2008](https://mospi.gov.in/sites/default/files/main_menu/national_industrial_classification/nic_2008_17apr09.pdf#page=116), printed p. 106, division 62, lists the four locally included subclasses 62011, 62012, 62013 and 62020.
- ASI describes NIC 2004 for its survey; MCA SPICe+ describes selection of a five-digit NIC. MoSPI also publishes newer classifications. The small local NIC 2008 map is non-exhaustive and its labels are references only. It cannot establish which edition was used for a particular CIN. Unmapped codes are retained without a warning. For pre-2008 incorporation years, the engine omits the optional NIC 2008 label. Neither missing labels nor that omission affect status.

## LLPIN

- [MCA List of LLPs registered during 2011](https://www.mca.gov.in/Ministry/pdf/List%20of%20LLPs-2011.pdf#page=63), p. 63, shows LLPIN/FLLPIN values such as AAA-5961. [MCA Form 3 LLP filing steps and FAQs](https://mca.gov.in/content/dam/mca/pdf/Revised-Filing-Steps-and-FAQs-of-Form-3-LLP-20230607.pdf#page=4), section 7, shows an LLPIN example AAA-1111.
- The strict engine accepts three ASCII letters, a hyphen and four digits. The UI input adapter may insert a missing hyphen or normalize a separator for a complete three-letter/four-digit shape, and reports each adjustment with the original input. The documents support the displayed pattern but do not establish an exhaustive list of exceptions or prefix allocation rules. FIU-IND describes LLPIN as seven alphanumeric characters, apparently counting without the displayed hyphen.
- [MCA LLP Form 8 instruction kit](https://www.mca.gov.in/content/dam/mca-aem-forms/instructionkits/Instruction%20Kit_LLP%20Form%20No.%208.pdf#page=9), p. 9, accepts LLPIN/FLLPIN in a shared field. The reviewed sources do not establish a reliable way to distinguish them from syntax alone. The engine reports an LLP-shaped identifier with jurisdiction not_determined. It does not support a separate FLLPIN category.
- No state, year, name, industry or listing status is inferred from the identifier. The serial is a string, not a year.

## Registry boundary

- [MCA Corporate Data Management Portal, Company Master Details](https://mcacdm.nic.in/company-master-details), Company and LLP Master Data sections, offers separate registry data. [MCA FO User Registration](https://www.mca.gov.in/content/mca/global/en/foportal/fo-user-registration.html), notes for company search, describes limitations on bulk access and data accuracy.
- No runtime lookup is performed. The engine never asserts that a company or LLP exists or is currently registered. A valid result means the implemented local checks passed.

## Phase 3 source recheck

On 2026-12-26 the Delhi government ASI instruction manual and MoSPI NIC 2008 PDF were accessible in the review tool. ASI section 3.3.3 lists the CIN segments and ownership codes, including an FLC description that differs from the FIU reference. The NIC document identifies the classification as a statistical standard. Neither establishes live registration or a complete historical mapping.

The FileSure assignment page, FIU PDF and several MCA links could not be opened in this recheck. The supplied assignment and earlier documented references remain the evidence for those items. Their current availability and contents could not be independently reconfirmed in this session.

## Company Intelligence source

Ministry of Corporate Affairs, [Registrars of Companies (RoC)-wise Company Master Data](https://data.gov.in/resource/registrars-companies-roc-wise-company-master-data), published by OGD Platform India under [GODL-India](https://data.gov.in/Godl). No endorsement is implied. Resource-specific license confirmation and public API quotas remain deployment gates. Dataset update metadata does not establish individual record verification dates.
