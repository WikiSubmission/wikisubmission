/**
 * WikiSubmission bylaws.
 *
 * Article 1 is the foundation: what the organization is for and what it may never become. The
 * articles after it are the machinery that keeps it: the board, how it decides, who acts for
 * it, money, publications, accountability and amendment.
 *
 * A rule stands once, in the article that owns it. Operating detail that is likely to change
 * belongs in a board policy, not here, and so does any duty the board could not keep every year.
 */

export interface BylawSection {
  number: string;
  title: string;
  text: string;
}

export interface BylawArticle {
  number: number;
  title: string;
  sections: BylawSection[];
}

export interface Bylaws {
  title: string;
  description: string;
  updated: string;
  file: string;
  /** The recital the document opens on. */
  recital: string;
  articles: BylawArticle[];
}

export const BYLAWS: Bylaws = {
  title: "Bylaws of WikiSubmission",
  description:
    "How WikiSubmission is governed: its foundation, the board, how it decides, money, publications, accountability, and continuity.",
  updated: "2026-12-18",
  file: "apps/web/content/bylaws.ts",
  recital:
    "WikiSubmission is a nonprofit corporation, exempt under section 501(c)(3) of the Internal Revenue Code and organized without voting members. It exists to serve God through religious, educational, and charitable work. No founder, director, donor, or generation owns its mission, and authority in it is a trust tied to a defined responsibility, never a spiritual rank or a personal entitlement. These bylaws say how it is stewarded so that it stays honest, free of coercion, able to correct itself, and able to outlast any one person.",

  articles: [
    {
      number: 1,
      title: "Foundation",
      sections: [
        {
          number: "1.1",
          title: "Purpose",
          text: "WikiSubmission is organized and operated exclusively for religious, educational, and charitable purposes within the meaning of section 501(c)(3) of the Internal Revenue Code. Its mission is to make the message of God accessible through trustworthy religious resources, education, research, creative work, community infrastructure, and free and open technology.",
        },
        {
          number: "1.2",
          title: "God alone",
          text: "WikiSubmission's foundation is Submission: devotion to God alone. It recognizes the Quran as the complete source of religious guidance. It affirms the worship of God alone, belief in the Hereafter, a righteous life, and the religion of Abraham: the Contact Prayers, the obligatory charity, fasting during Ramadan, and pilgrimage for those able to perform it.\n\nIts work rests on Quran: The Final Testament, the English translation by Rashad Khalifa, and on the research into the Quran's mathematical structure published with it. It preserves this body of work and makes it accessible.\n\nNo person or institution is an object of religious devotion here, and none may stand in the place of God, the Quran, evidence, or individual conscience. The board has no authority to declare any person's standing before God.",
        },
        {
          number: "1.3",
          title: "Evidence and honesty",
          text: "Conviction does not remove the duty to examine evidence honestly. WikiSubmission protects sincere questioning, study, disagreement, and changes of understanding made in good faith, and no reputation, office, seniority, wealth, or past contribution places a claim beyond examination.\n\nThe organization states no more than its evidence supports, says so where uncertainty or disagreement exists, and corrects its errors openly.",
        },
        {
          number: "1.4",
          title: "Freedom of conscience",
          text: "Participation is voluntary. WikiSubmission informs and persuades by evidence, and leaves each person free to verify and to decide. It must not obtain agreement or obedience through threats, humiliation, retaliation, religious intimidation, social exclusion, misuse of private information, or abuse of organizational access. No person may be pressured to give up a legal right, accept mistreatment, conceal wrongdoing, or affirm a religious conclusion in order to keep a role, a reputation, or access to WikiSubmission's resources.\n\nChoosing what WikiSubmission publishes, lists, or promotes under its name is not such pressure. Declining to list or promote restricts no one's reading or use of its resources and is no finding about any person's standing before God.",
        },
        {
          number: "1.5",
          title: "Stewardship, not ownership",
          text: "WikiSubmission belongs to no founder, family, faction, donor, director, or generation. Authority exists only to serve its exempt purposes, follows a defined responsibility, and ends when that responsibility ends. No one receives a permanent seat, a greater vote, an ownership interest, a right of succession, or a religious rank by founding, funding, building, or leading the organization.\n\nThe organization must be able to continue without any particular person, and it must not form around a personality, a family line, a private following, or a faction.",
        },
        {
          number: "1.6",
          title: "Consultation",
          text: "WikiSubmission is governed by consultation and freely reached agreement, never by the domination of a majority. Every director has equal standing, and the board decides as Article 3 provides. A dissenting director need not yield because the others are more numerous, and may not use dissent to extract an unrelated concession or a personal advantage.",
        },
        {
          number: "1.7",
          title: "Law and limits",
          text: "WikiSubmission acts under applicable law, its articles of incorporation, these bylaws, and board policies, in that order of authority, and nothing here authorizes unlawful conduct.\n\nIt does not participate or intervene in any political campaign for or against a candidate for public office, and it keeps any legislative activity within the limits the law sets for an exempt organization. People who serve it keep their civic freedoms when acting for themselves, and their personal views are not its positions.",
        },
        {
          number: "1.8",
          title: "Protection of this article",
          text: "Article 1 may be amended only under Section 8.2. No policy, delegation, emergency action, contract, venture, merger, or interpretation may do indirectly what these bylaws prohibit directly.",
        },
      ],
    },

    {
      number: 2,
      title: "The board of directors",
      sections: [
        {
          number: "2.1",
          title: "Governing body",
          text: "WikiSubmission has no voting members. Its powers, property, and affairs are directed by or under the authority of the board of directors, subject to law, the articles of incorporation, and these bylaws. Contributors, advisers, donors, users, and supporters acquire no vote, ownership interest, or power to bind WikiSubmission through participation or support.",
        },
        {
          number: "2.2",
          title: "Size and qualifications",
          text: "The board has at least three and at most seven directors, and sets the number of seats within that range.\n\nA director must be at least eighteen years old, affirm Article 1, accept the fiduciary duties of nonprofit governance, exercise independent judgment, and have the time to take part. Directors are chosen for character, judgment, competence, and willingness to consult and to serve, not for wealth, popularity, technical control, family relationship, seniority, or religious reputation. Directors need not share every interpretation. Each must be able to govern faithfully within Article 1.",
        },
        {
          number: "2.3",
          title: "Election and terms",
          text: "A director is elected by the agreement of every director in office, each candidate considered separately, after enough time and experience to judge the candidate's conduct, availability, and conflicts. The candidate receives these bylaws and accepts them in writing.\n\nA term is three years and may be renewed without limit. Renewal is never automatic: it requires the agreement of every other director, and a director does not vote on their own renewal or on their own successor. A director whose term has ended serves until renewed or until a successor takes the seat. The directors in office when these bylaws are adopted begin a term on that day.",
        },
        {
          number: "2.4",
          title: "Duties of a director",
          text: "A director acts in good faith, with the care an ordinarily prudent person would use in a like position, and in a manner the director reasonably believes to be in the best interests of WikiSubmission and its mission. A director may rely in good faith on competent advice and reports, but the decision and the responsibility for it stay personal. Directors do not vote by proxy.\n\nWikiSubmission may name its directors and officers and disclose what law and accountability require, including material conflicts and any compensation it pays them. A director's home address, personal contact details, and unrelated private matters stay private.",
        },
        {
          number: "2.5",
          title: "Resignation and vacancies",
          text: "A director may resign by written notice. Absence, illness, or hardship does not by itself end a seat. The board first considers accommodation, leave, or an agreed transition.\n\nThe remaining directors fill a vacancy without unnecessary delay. A sole remaining director may act only as law permits and only to restore a functioning board. No relative, executor, employee, donor, or associate succeeds to a seat, and no private person acquires WikiSubmission's assets or governing rights because governance has lapsed.",
        },
        {
          number: "2.6",
          title: "Removal",
          text: "To the extent law permits, a director may be removed only for substantial cause as Section 7.1 describes it, or for prolonged inability to perform the essential duties of the seat, and only after fair process. The director receives written notice of the grounds and the proposed action at least twenty-one days before the decision, with a reasonable opportunity to respond. Where serious allegations are disputed, the board obtains an independent review of the facts before it decides.\n\nThe affected director does not vote. Removal requires the agreement of every other director, and of at least two. The board records the grounds, the effective date, and the transition.",
        },
      ],
    },

    {
      number: 3,
      title: "Decisions",
      sections: [
        {
          number: "3.1",
          title: "Agreement of every director",
          text: "Except where these bylaws expressly provide otherwise, the board acts only by the affirmative agreement of every director in office who is entitled to vote on the matter, given at a meeting or in writing. Silence, absence, and abstention are not agreement, and the chair has no casting vote. A director may agree while asking that a reservation be recorded.\n\nA director is not entitled to vote where these bylaws exclude that director: on a matter in which the director has a conflict of interest, and on the director's own compensation, renewal, successor, or removal.\n\nWhere a policy the board has adopted sets a standing default, such as a community listing that stands unless it is found to fall short, the board action is the departure from that default, and it requires the same agreement.",
        },
        {
          number: "3.2",
          title: "Good faith and disagreement",
          text: "Each director explains material concerns honestly, listens, and separates principled objection from preference and personal interest. No director may use control of money, credentials, infrastructure, information, or timing to pressure another, or use the agreement rule in bad faith to gain a personal benefit, shield misconduct, retaliate, or disable the organization.\n\nA proposal without full agreement is not approved, and no one may force approval because delay is inconvenient. The board then looks for the narrowest point of disagreement and considers revision, more evidence, a smaller or reversible step, or an impartial facilitator who advises and decides nothing.\n\nUntil the board agrees otherwise, what it last approved stays in force: directors and officers serve until their successors take office, and WikiSubmission may meet its ordinary and necessary expenses at the level of the last approved budget. A failure to agree excuses no legal duty and no continuing harm, which the board keeps working to resolve.",
        },
        {
          number: "3.3",
          title: "Meetings",
          text: "The board holds an annual meeting and meets as often as its work requires. At the annual meeting it appoints the officers, approves the budget, receives each director's conflict disclosures, and reviews the organization's continuity under Section 7.3.\n\nAny director may call a meeting on seven days' notice with an agenda, or on forty-eight hours' notice when the matter is urgent. A longer notice period elsewhere in these bylaws controls. Notice may be given electronically, and a director waives it in writing or by attending without objection. A meeting may be held by any means through which all participating directors can hear one another.\n\nA majority of the directors in office, and never fewer than two, must take part for the board to deliberate. A director who is absent gives or withholds agreement in writing under Section 3.4.",
        },
        {
          number: "3.4",
          title: "Written action",
          text: "The board may act without a meeting by the written consent of every director in office who is entitled to vote on the matter. Electronic consent is valid when the organization can verify the director and preserve the record.",
        },
        {
          number: "3.5",
          title: "Emergency action",
          text: "When delay would create an imminent material risk to people, charitable assets, data, systems, legal compliance, or essential operations, a responsible officer may take the smallest necessary and reversible action to contain it, with a second authorized person's agreement when time allows, and promptly notifies every director. The board reviews the action as soon as practicable. A restriction ends when it is no longer needed or is replaced by an approved measure, and a temporary restriction on a person is not a finding against them.\n\nEmergency authority protects and does not legislate. It may not be used to settle an ordinary disagreement, remove a director, amend a governing document, dissolve the organization, or transfer its essential assets.",
        },
      ],
    },

    {
      number: 4,
      title: "Officers and delegation",
      sections: [
        {
          number: "4.1",
          title: "Officers",
          text: "Each year the board appoints a president, a secretary, and a treasurer, and may create other offices. The president chairs the board, facilitates consultation, and follows up on decisions. The secretary keeps the notices, minutes, resolutions, and corporate records. The treasurer oversees the financial records, controls, reporting, and filings.\n\nAn office carries its assigned duties and nothing more: no greater vote, religious rank, or ownership. The three offices are held by different people where practicable, and approval, recordkeeping, and custody are divided so that no one person controls every part of a material transaction.",
        },
        {
          number: "4.2",
          title: "Delegation and policies",
          text: "The board may delegate a defined project, area, recurring responsibility, or budget to an officer, employee, contractor, volunteer, or team. A delegation states its scope, its limits, any spending authority, and how it reports, and within it routine decisions need no further vote. Delegation does not transfer the board's responsibility, and a title or role confers no board vote and no power to bind WikiSubmission beyond what is expressly delegated.\n\nThe board may adopt policies for recurring matters, such as finance, conflicts of interest, privacy, publication standards, and community listings. A policy must be consistent with these bylaws and may not alter Article 1 or a voting requirement.",
        },
        {
          number: "4.3",
          title: "Matters reserved to the board",
          text: "Only the board itself may approve the annual budget; the election or removal of directors; the appointment of officers; borrowing or guarantees; compensation of directors or officers; material transactions with related parties; major new ventures; the disposition of essential assets; material changes to official religious publications or organizational positions; mergers; dissolution; and amendments to governing documents. A reserved decision may not be divided into smaller transactions or routed through a delegate to avoid the board.",
        },
      ],
    },

    {
      number: 5,
      title: "Money and conflicts of interest",
      sections: [
        {
          number: "5.1",
          title: "Charitable assets",
          text: "WikiSubmission's money, property, name, and other assets are held solely for its exempt purposes. No part of its net earnings may inure to the benefit of any director, officer, donor, founder, contributor, or other private person, except reasonable compensation for services actually rendered and reimbursement of legitimate expenses. WikiSubmission makes no loans to its directors or officers.\n\nThe board approves an annual budget and sets the fiscal year. WikiSubmission keeps accurate books, keeps its funds separate from any person's, and gives at least two authorized people independent sight of every material account. No one approves their own compensation or reimbursement.",
        },
        {
          number: "5.2",
          title: "Conflicts of interest",
          text: "Directors and officers disclose any financial, family, business, romantic, or other personal interest that could reasonably impair their judgment on a WikiSubmission matter: on joining, each year, and whenever one arises. Disagreement, criticism of leadership, a religious interpretation, friendship, or a report of wrongdoing is not by itself a conflict.\n\nA conflicted person discloses the facts and leaves both the deliberation and the decision, except to answer questions from the other directors. Where fewer than two disinterested directors remain, the board obtains independent advice before it acts.\n\nA transaction with a director, an officer, their close family, or a related business must be fair to WikiSubmission and serve its purposes. The record names the relationship, the alternatives or comparisons considered, and the basis for finding the terms reasonable.",
        },
        {
          number: "5.3",
          title: "Compensation",
          text: "Directors are not paid for board service. A director may be paid for separate and necessary work if the arrangement is reasonable, documented in advance, and approved without that director. All compensation must reflect actual services and be reasonable for the work, the market, and WikiSubmission's resources.",
        },
        {
          number: "5.4",
          title: "Donations",
          text: "A donation buys no governing authority, religious influence, appointment, favorable publication, or say over the organization's conclusions. WikiSubmission honors the lawful restrictions it accepts, and may decline or return a gift whose conditions conflict with the mission, create private benefit, or compromise its independence.",
        },
        {
          number: "5.5",
          title: "Ventures and separate entities",
          text: "WikiSubmission may operate, own, license, or join ventures and revenue-generating activities that advance its purposes. Revenue alone does not make an activity consistent with them. A material commitment with a separate entity is made in an enforceable written agreement, and no separate entity may be used to evade a restriction that binds WikiSubmission.",
        },
        {
          number: "5.6",
          title: "Indemnification and insurance",
          text: "To the extent law permits and its tax-exempt status allows, WikiSubmission indemnifies a current or former director or officer against liability and reasonable expenses incurred because of that service, where the person acted in good faith and in a manner reasonably believed to be in the organization's best interests. It does not indemnify conduct that was fraudulent, knowingly unlawful, or for improper personal benefit, and each request is decided as law requires by directors with no interest in the matter. The board may advance expenses against a written undertaking to repay them, and may purchase insurance for directors, officers, and volunteers.",
        },
      ],
    },

    {
      number: 6,
      title: "Publications, technology, and personal data",
      sections: [
        {
          number: "6.1",
          title: "Sources and corrections",
          text: "WikiSubmission keeps reliable provenance for what it publishes: where practicable, the source, author, edition, date, permissions, and any material editorial change. It keeps scripture, each author's work, historical material, and its own commentary clearly distinct. It never silently alters another person's work, and it presents nothing made by itself, its contributors, or its software as scripture or as another person's words.\n\nA significant factual, textual, mathematical, historical, or attribution correction leaves a public record of what changed and why.",
        },
        {
          number: "6.2",
          title: "Free and open access",
          text: "Core religious and educational resources remain free to all, without payment, donation, account, or agreement with the organization. Optional products and services may charge reasonable fees, but payment never stands between a person and essential religious material, and no advertiser, sponsor, or commercial relationship shapes a religious conclusion.\n\nSoftware WikiSubmission owns is released under open-source terms where that is compatible with security, privacy, licensing, and the mission. Keeping a material system closed requires a documented organizational reason, never personal control.",
        },
        {
          number: "6.3",
          title: "Artificial intelligence",
          text: "A person remains answerable for what WikiSubmission publishes and for what its systems do, artificial intelligence included.\n\nAI output is never presented as scripture, as another person's words, or as a religious ruling. On a religious question, an AI system says no more than its sources support, shows those sources so that the reader can check them, and states uncertainty where it exists. AI-written religious material is identified as such wherever a reader could otherwise take it for an original source or for human scholarship.",
        },
        {
          number: "6.4",
          title: "Privacy",
          text: "WikiSubmission collects and keeps only the personal information its work, legal duties, security, or administration reasonably require, protects it in proportion to the risk, and never sells it. Private correspondence, personal disclosures, donor information, and contributor identities are never used for leverage, retaliation, or religious pressure.",
        },
      ],
    },

    {
      number: 7,
      title: "Accountability, records, and continuity",
      sections: [
        {
          number: "7.1",
          title: "Concerns and fair review",
          text: "Anyone may report suspected wrongdoing affecting WikiSubmission. A good-faith report is not misconduct even when it is not substantiated, and WikiSubmission prohibits retaliation against anyone for reporting in good faith, refusing an unlawful instruction, taking part honestly in a review, or contacting lawful authorities.\n\nNo one implicated in a complaint controls its review. Action rests on reasonably established facts, and the person affected receives notice of the allegations and a real opportunity to respond before a final decision.\n\nSubstantial cause is fraud, theft, material misuse of assets, deliberate falsification, serious harassment, retaliation, abuse of confidential information, sabotage, grave breach of fiduciary duty, repeated refusal to perform essential duties after notice, bad-faith use of the agreement rule as Section 3.2 describes it, or comparable misconduct. Sincere disagreement, criticism, a minority position, or the disfavor of an influential person is never cause.\n\nA board seat, an office, employment, a volunteer role, and technical access are distinct. Ending one does not end another without a separate decision.",
        },
        {
          number: "7.2",
          title: "Records and transparency",
          text: "WikiSubmission keeps accurate minutes, resolutions, governing documents, accounts, material contracts, conflict disclosures, and every other record that law requires. Minutes record decisions, recusals, significant reservations, delegations, and emergency actions. No record relevant to an active complaint, investigation, audit, or legal dispute is destroyed.\n\nWikiSubmission publishes its current governing documents, its directors and principal officers, its legally required public filings, and meaningful information about its finances, including a financial summary at least once a year. Transparency yields only to legitimate privacy, security, legal privilege, and contractual confidentiality.",
        },
        {
          number: "7.3",
          title: "Property, access, and continuity",
          text: "Domains, repositories, financial and software accounts, mailing lists, archives, credentials, licenses, and other essential assets are owned or controlled by WikiSubmission. No one may withhold property, credentials, access, or records to force a vote, obtain payment, retaliate, or gain leverage, and access changes promptly when responsibility changes.\n\nNo essential system may rest on one person's private account, memory, device, or goodwill. WikiSubmission maintains at least two independent authorized paths of access or recovery for each critical system where practicable, and each year the board reviews critical credentials, backups, financial access, legal filings, and the people responsible for each.\n\nThe ownership or license of significant contributed work is documented. Participation alone transfers no rights.",
        },
      ],
    },

    {
      number: 8,
      title: "Amendment and dissolution",
      sections: [
        {
          number: "8.1",
          title: "Amendments",
          text: "Any director may propose an amendment. Its full text and a written explanation reach every director at least thirty days before final action. Adoption requires the agreement of every director entitled to vote, at least three directors in office, and any further approval that law or the articles of incorporation require.",
        },
        {
          number: "8.2",
          title: "Amendments to Article 1",
          text: "An amendment to Article 1 requires sixty days' notice in place of thirty, at least two consultations separated by time for reflection, and a unanimous finding that it preserves, clarifies, or more faithfully expresses WikiSubmission's religious and charitable identity.\n\nNo amendment may authorize private ownership of WikiSubmission, hereditary authority, personal religious supremacy, coercion of conscience, private benefit, or conduct incompatible with its charitable status.",
        },
        {
          number: "8.3",
          title: "Restructuring and dissolution",
          text: "Creating voting membership, a merger, a transfer of all or substantially all assets, and voluntary dissolution each require the agreement of every director entitled to vote, at least three directors in office, and compliance with law and the articles of incorporation. None may be used to escape Article 1, enrich a private person, or place public religious resources under private control.\n\nOn dissolution, after lawful liabilities are paid or provided for and valid restrictions are honored, the remaining assets go, as the articles of incorporation and section 501(c)(3) require, to one or more qualifying organizations whose purposes are reasonably consistent with WikiSubmission's mission. None may be distributed for the private benefit of any person. Where lawful and practicable, the organization preserves public access to its works, archives, and openly licensed software.",
        },
      ],
    },
  ],
};
