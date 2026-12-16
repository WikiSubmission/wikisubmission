/**
 * WikiSubmission bylaws.
 *
 * Article 1 is the covenant: what the organization is for and what it may never become. The
 * articles after it are the machinery that keeps the covenant: the board, how it decides, who
 * acts for it, money, publications, accountability and amendment.
 *
 * A rule stands once, in the article that owns it. Operating detail that is likely to change
 * belongs in a board policy, not here.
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
    "The governing covenant of WikiSubmission: religious purpose, stewardship, the board, consultation, money, publications, accountability, and continuity.",
  updated: "2026-12-16",
  file: "apps/web/content/bylaws.ts",
  recital:
    "WikiSubmission is a nonprofit corporation, exempt under section 501(c)(3) of the Internal Revenue Code and organized without voting members. It exists to serve God through religious, educational, and charitable work. No founder, director, donor, contributor, or generation owns its mission. Authority here is a trust tied to a defined responsibility, never a spiritual rank or a personal entitlement. These bylaws say how the organization is stewarded so that it stays open to evidence, free of coercion, able to correct itself, and able to outlast any one person.",

  articles: [
    {
      number: 1,
      title: "The covenant",
      sections: [
        {
          number: "1.1",
          title: "Purpose",
          text: "WikiSubmission is organized and operated exclusively for religious, educational, and charitable purposes within the meaning of section 501(c)(3) of the Internal Revenue Code. Its mission is to make the message of God accessible through trustworthy religious resources, education, research, creative work, community infrastructure, and free and open technology, with particular attention to the message of worldwide unity presented by Dr. Rashad Khalifa.",
        },
        {
          number: "1.2",
          title: "God alone",
          text: "WikiSubmission's foundation is devotion to God alone. It recognizes the Quran as the complete source of religious guidance, and it studies, preserves, and makes accessible the work of Dr. Rashad Khalifa, including his presentation of the Quran's mathematical structure.\n\nIt affirms worship of God alone, belief in the Hereafter, and the religion of Abraham: the Contact Prayers, the obligatory charity, fasting during Ramadan, and pilgrimage for those able to perform it. It values truthfulness, justice, compassion, humility, patience, generosity, and service.\n\nNo person or institution is an object of religious devotion here, and none may stand in the place of God, the Quran, evidence, or individual conscience. The board has no authority to declare any person's standing before God.",
        },
        {
          number: "1.3",
          title: "Evidence and honesty",
          text: "Conviction does not remove the duty to examine evidence honestly. WikiSubmission protects sincere questioning, study, disagreement, and changes of understanding made in good faith. Reputation, office, seniority, wealth, popularity, or past contribution places no claim beyond examination.\n\nThe organization states no more than its evidence supports and says so where uncertainty or disagreement exists. It keeps the Quran, the words and works of Dr. Rashad Khalifa, the work of other authors, historical material, and its own analysis clearly distinct.\n\nIt corrects its errors openly.",
        },
        {
          number: "1.4",
          title: "Freedom of conscience",
          text: "Participation is voluntary. WikiSubmission must not obtain agreement or obedience through threats, humiliation, retaliation, manufactured dependency, religious intimidation, social exclusion, misuse of private information, or abuse of organizational access.\n\nNo person may be pressured to give up a legal right, accept mistreatment, conceal wrongdoing, or affirm a religious conclusion in order to keep a role, a relationship, a reputation, or access to WikiSubmission's resources.\n\nThe organization informs and persuades by evidence, and leaves each person free to verify and to decide.\n\nChoosing what WikiSubmission publishes, lists, or promotes under its name is not such pressure. Declining to list or promote restricts no one's reading or use of its resources and is no finding about any person's standing before God.",
        },
        {
          number: "1.5",
          title: "Stewardship, not ownership",
          text: "WikiSubmission belongs to no founder, family, faction, donor, director, contributor, or generation. Authority exists only to serve its exempt purposes, follows a defined responsibility, and ends when that responsibility ends.\n\nNo one receives a permanent seat, special vote, veto, ownership interest, succession right, or religious rank by founding, funding, building, or leading the organization.\n\nThe organization must be able to continue without any particular person. Its systems, records, finances, credentials, and intellectual property are organizational assets, and it must not form around a personality, a hereditary line, a private following, or a faction.",
        },
        {
          number: "1.6",
          title: "Consultation",
          text: "WikiSubmission is governed by consultation and freely reached agreement, never by the domination of a majority. Every director has equal standing. Except where these bylaws expressly provide otherwise, a board decision requires the agreement of every director entitled to vote on it.\n\nA dissenting director need not yield because the others are more numerous, and may not use dissent to extract an unrelated concession or a personal advantage. Failure to agree is itself an outcome. No one may force approval because delay is inconvenient or the result seems good.",
        },
        {
          number: "1.7",
          title: "Nonpartisanship",
          text: "WikiSubmission does not participate or intervene in any political campaign for or against a candidate for public office, and its money, property, publications, accounts, and name must not be used to do so. Any legislative or public-policy activity must stay within its exempt purposes and the limits of law.\n\nPeople who serve the organization keep their civic freedoms when acting for themselves. Their personal views are not organizational positions.",
        },
        {
          number: "1.8",
          title: "Law and precedence",
          text: "WikiSubmission acts under applicable law, its articles of incorporation, these bylaws, and board policies, in that order of authority. Nothing here authorizes unlawful conduct. Where a legal requirement appears to conflict with a practice or a religious interpretation, the board seeks competent advice and chooses a lawful course that keeps these principles as fully as possible.",
        },
        {
          number: "1.9",
          title: "Protection of this article",
          text: "Article 1 is the organization's covenant. It may be amended only under Section 8.2, and never for convenience, growth, fundraising, influence, a donor, a leader, or a passing conflict. No policy, delegation, emergency action, contract, venture, merger, or interpretation may do indirectly what these bylaws prohibit directly.",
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
          text: "WikiSubmission has no voting members. Its powers, property, and affairs are directed by or under the authority of the board of directors, subject to law, the articles of incorporation, and these bylaws.\n\nContributors, advisers, donors, users, and supporters acquire no vote, ownership interest, or power to bind WikiSubmission through participation or support.",
        },
        {
          number: "2.2",
          title: "Size and qualifications",
          text: "The board has at least three and at most seven directors. The board sets the number of seats within that range by unanimous approval.\n\nA director must be at least eighteen years old, affirm Article 1, accept the fiduciary duties of nonprofit governance, exercise independent judgment, disclose conflicts, and have the time to take part. Directors are chosen for character, judgment, competence, and willingness to consult and to serve, not for wealth, popularity, technical control, family relationship, seniority, or religious reputation.\n\nDirectors need not share every interpretation. Each must be able to govern faithfully within Article 1.",
        },
        {
          number: "2.3",
          title: "Election and terms",
          text: "A director is elected by the agreement of every current director entitled to vote, each candidate considered separately, after enough time and experience to judge the candidate's conduct, availability, conflicts, and financial relationships with WikiSubmission. The candidate must receive these bylaws and accept them in writing.\n\nA term is three years. There is no term limit; reelection requires the same unanimous approval and is never automatic. A director whose term has expired may continue only as law permits while an orderly succession is completed.\n\nEach year the board reviews every director's participation, workload, and conflicts, and its own succession needs.",
        },
        {
          number: "2.4",
          title: "Duties of a director",
          text: "A director acts in good faith, with the care an ordinarily prudent person would use in a like position, and in a manner the director reasonably believes to be in the best interests of WikiSubmission and its mission. A director may rely in good faith on competent advice and reports, but the decision and the responsibility for it stay personal. Directors do not vote by proxy and may not hand their vote or their judgment to another.\n\nBoard service is a public trust. WikiSubmission may name its directors and principal officers and disclose what law and accountability reasonably require, including material conflicts and any compensation it pays them. A director's home address, personal contact details, security information, and unrelated private matters stay private.",
        },
        {
          number: "2.5",
          title: "Resignation, leave, and vacancies",
          text: "A director may resign by written notice. Absence, illness, travel, or hardship does not by itself end a seat or forfeit a vote; the board first considers accommodation, redistributed work, leave, or an agreed transition.\n\nThe remaining directors fill a vacancy without unnecessary delay and by unanimous agreement. If fewer than a quorum remain, they may act as law permits only to restore a functioning board. If no directors remain, governance is restored through the lawful corporate or judicial process in the manner most faithful to Article 1; no private person acquires WikiSubmission's assets or governing rights because governance has lapsed.\n\nNo relative, executor, employee, administrator, donor, or associate succeeds to a seat automatically.",
        },
        {
          number: "2.6",
          title: "Removal",
          text: "To the extent law permits, a director may be removed only for substantial cause as Section 7.2 describes it, or for prolonged inability to perform the essential duties of the seat, and only after fair process. The director receives written notice of the grounds and the proposed action at least twenty-one days before the decision, with a reasonable opportunity to respond. Where serious allegations are disputed, the board should obtain an independent review of the facts before it votes.\n\nThe affected director does not vote. Removal requires the affirmative vote of every other director entitled to vote, and at least two such votes. The board records the grounds, the effective date, and the transition.",
        },
      ],
    },

    {
      number: 3,
      title: "Consultation and decisions",
      sections: [
        {
          number: "3.1",
          title: "Unanimous approval",
          text: "Except where these bylaws expressly provide otherwise, board action requires the affirmative approval of every current director entitled to vote on the matter. Silence, absence, abstention, and refusal to participate are not approval. The chair has no casting vote.\n\nA director may approve while asking that a material reservation be recorded. Approval is consent for the action to proceed, not a claim that every concern is gone.\n\nWhere a policy adopted by unanimous approval sets a standing default, such as a community listing that stands unless it is found to fall short, the board action is the departure from that default, and it requires the same approval.",
        },
        {
          number: "3.2",
          title: "Good faith",
          text: "Consultation exists to bring out the facts, test the reasoning, understand who is affected, correct error, and reach an outcome each director can accept in good conscience. Each director explains material concerns honestly, listens, stays open to revision, and separates principled objection from preference, inconvenience, personal conflict, and personal interest.\n\nNo director may use control of money, credentials, infrastructure, property, private information, staffing, or timing to pressure another, or make approval depend on an unrelated concession. No director may use the unanimity rule in bad faith to gain a personal benefit, shield misconduct, retaliate, or disable the organization.",
        },
        {
          number: "3.3",
          title: "Proposals and proportion",
          text: "A material proposal states its purpose, evidence, cost, risks, alternatives, the people responsible, and whether it can be undone. The record is proportionate to the consequence: a routine matter needs little, and a major decision leaves enough for a future director to understand why it was made. Where a smaller or reversible step would serve, the board prefers it.\n\nFor a decision that materially affects contributors, users, communities, or public resources, the board seeks proportionate input from people with relevant knowledge or a substantial interest. That input informs the directors and creates no vote. Board unanimity does not by itself show that everyone affected was treated justly.",
        },
        {
          number: "3.4",
          title: "When agreement is not reached",
          text: "A proposal without unanimous approval is not approved. The board identifies the narrowest point of disagreement and considers revision, more evidence, a smaller or reversible step, a limited trial, or delay. For an important disagreement that persists, the board should pause and may engage an impartial facilitator acceptable to the directors, who advises and decides nothing.\n\nThe existing condition earns no protection from a failed proposal. If it is causing material harm or breaching a legal duty, the board keeps consulting and uses whatever lawful authority already exists to address it.",
        },
        {
          number: "3.5",
          title: "Meetings, notice, and quorum",
          text: "The board meets at least quarterly, including an annual meeting, and any director may call a meeting. A regular meeting requires seven days' notice and an agenda; an urgent meeting requires forty-eight hours' notice. A longer notice period elsewhere in these bylaws controls. Notice may be given electronically, and a director may waive it in writing or by attending without objection. A meeting may be held in person or by any means through which all participating directors can hear one another.\n\nA majority of the directors in office, and never fewer than two, is a quorum for deliberation. Quorum does not lower the requirement of Section 3.1: a matter is finally approved only when every director entitled to vote, present or not, has affirmatively agreed.",
        },
        {
          number: "3.6",
          title: "Written action",
          text: "The board may act without a meeting by the written consent of every current director entitled to vote on the matter. Electronic consent is valid when the organization can verify the director and preserve the record. Silence, nonresponse, or written abstention is never consent.",
        },
      ],
    },

    {
      number: 4,
      title: "Officers, delegation, and emergencies",
      sections: [
        {
          number: "4.1",
          title: "Officers",
          text: "Each year the board appoints a president or chair, a secretary, and a treasurer, and may create other offices. The chair facilitates consultation and follows up on decisions. The secretary keeps the notices, minutes, resolutions, governing documents, and corporate records. The treasurer oversees financial records, reporting, controls, and filings.\n\nAn office carries its assigned duties and nothing more: no superior vote, religious rank, or ownership. While the board has three directors, the three offices should be held by different directors where practicable. Approval, recordkeeping, and custody are divided so that no one person controls every part of a material transaction.",
        },
        {
          number: "4.2",
          title: "Delegation",
          text: "The board may unanimously delegate a defined project, area, recurring responsibility, or budget to an officer, employee, contractor, volunteer, or team. A delegation states its scope, its limits, any spending authority, how it reports, and when it is reviewed. Within it, routine decisions need no further vote.\n\nDelegation does not transfer the board's responsibility. A delegate may not exceed the authority granted or use it to claim personal ownership of organizational work, systems, people, or assets. A title or role confers no board vote and no power to bind WikiSubmission beyond what is expressly delegated.\n\nEach contributor's responsibilities, access, compensation, supervision, and confidentiality, and the ownership and licensing of their work, are documented at a level suited to the role.",
        },
        {
          number: "4.3",
          title: "Matters reserved to the board",
          text: "Only the board itself may approve the annual budget; the election or removal of directors; the appointment of principal officers; borrowing or guarantees; compensation of directors or officers; material related-party transactions; major new ventures; the disposition of essential assets; material changes to official religious publications or organizational positions; mergers; dissolution; amendments to governing documents; and anything else it reserves by policy.\n\nA reserved decision may not be divided into smaller transactions or routed through a delegate to avoid the board.",
        },
        {
          number: "4.4",
          title: "Policies",
          text: "The board may adopt policies for recurring matters, including finance, conflicts of interest, compensation, information security, privacy, contributor access, publication standards, community listings, artificial intelligence, intellectual property, records retention, and incident response. A policy must be consistent with these bylaws and may not alter the covenant or a voting requirement.",
        },
        {
          number: "4.5",
          title: "Emergency action",
          text: "When delay would create an imminent material risk to people, charitable assets, data, systems, legal compliance, or essential operations, a responsible officer may take the smallest necessary and reversible action to contain it. The officer obtains a second authorized person's agreement when time allows, documents the circumstances, and promptly notifies every director.\n\nThe board reviews the action as soon as practicable. A restriction ends when it is no longer needed or is replaced by a properly approved measure, and a temporary restriction on a person is not a finding against them.\n\nEmergency authority protects; it does not legislate or set precedent. It may not be used to settle an ordinary disagreement, remove a director, amend a governing document, change the covenant, dissolve the organization, or transfer substantially all of its assets.",
        },
      ],
    },

    {
      number: 5,
      title: "Money, property, and conflicts of interest",
      sections: [
        {
          number: "5.1",
          title: "Charitable assets",
          text: "WikiSubmission's money, property, labor, name, and other assets are held solely for its exempt purposes. No part of its net earnings may inure to the benefit of any director, officer, donor, founder, contributor, or other private person, except reasonable compensation for services actually rendered and reimbursement of legitimate expenses, each approved through a fair process.\n\nWikiSubmission makes no loans to its directors or officers, and its assets are no one's personal credit, collateral, or property.",
        },
        {
          number: "5.2",
          title: "Budget and controls",
          text: "The board approves an annual budget and sets the fiscal year. WikiSubmission keeps accurate books and supporting records, reconciles its accounts regularly, and keeps its funds separate from any person's.\n\nAt least two authorized people should have independent sight of every material account. No one approves their own compensation or reimbursement. Material payments receive independent review under a written financial-controls policy, and related payments or contracts may not be split to avoid a threshold.",
        },
        {
          number: "5.3",
          title: "Conflicts of interest",
          text: "Directors and principal officers disclose any financial, family, business, romantic, or other personal interest that could reasonably impair their judgment on a WikiSubmission matter: on joining, each year, and whenever one arises. Disagreement, criticism of leadership, a religious interpretation, friendship, or a report of wrongdoing is not by itself a conflict.\n\nA conflicted person discloses the facts and leaves both the deliberation and the decision, except to answer questions from the disinterested directors, and has no veto. Approval requires every director entitled to vote after the recusal. Where too few disinterested directors remain to judge the matter reliably, the board seeks independent advice.\n\nA transaction with a director, an officer, their close family, or a related business must be fair to WikiSubmission and serve its purposes. The record names the relationship, the alternatives or comparisons considered, and the basis for finding the terms reasonable.",
        },
        {
          number: "5.4",
          title: "Compensation",
          text: "Directors are not paid for board service. A director may be paid for separate and necessary work if the arrangement is reasonable, documented in advance, and approved without that director under Section 5.3.\n\nAll compensation must reflect actual services and be reasonable for the work, the market, and WikiSubmission's resources. A surplus is no one's entitlement.",
        },
        {
          number: "5.5",
          title: "Donations",
          text: "A donation buys no governing authority, religious influence, appointment, favorable publication, private access, or say over the organization's conclusions.\n\nWikiSubmission honors the lawful restrictions it accepts. It may decline or return a gift whose conditions conflict with the mission, create private benefit, compromise independence, or impose obligations out of proportion to the gift.",
        },
        {
          number: "5.6",
          title: "Ventures and separate entities",
          text: "WikiSubmission may operate, own, license, or join mission-consistent ventures, products, and revenue-generating activities when the board finds that doing so responsibly advances its purposes. Before approving a material venture, the board documents its purpose, public benefit, ownership, financial exposure, conflicts, risks, use of WikiSubmission's name and intellectual property, and the tax and legal considerations. Revenue alone does not make an activity consistent with the exempt purposes.\n\nA material commitment with a separate entity on revenue, intellectual property, the name, charitable support, data, or continuing obligations must be in an enforceable written agreement. WikiSubmission may not use a separate entity to evade a restriction that binds the nonprofit.",
        },
        {
          number: "5.7",
          title: "Indemnification and insurance",
          text: "To the extent law permits and its tax-exempt status allows, WikiSubmission indemnifies a current or former director or officer against liability and reasonable expenses incurred because of that service, where the person acted in good faith and in a manner reasonably believed to be in the organization's best interests. It does not indemnify conduct that was fraudulent, knowingly unlawful, or for improper personal benefit. Each request is decided as law requires by directors with no interest in the matter.\n\nThe board may advance expenses against a written undertaking to repay them, and may purchase insurance for directors, officers, and volunteers.",
        },
      ],
    },

    {
      number: 6,
      title: "Publications, technology, and personal data",
      sections: [
        {
          number: "6.1",
          title: "Sources and attribution",
          text: "WikiSubmission keeps reliable provenance for the religious texts, translations, historical materials, mathematical claims, quotations, and recordings it publishes: where practicable, the source, author, edition, date, permissions, and material editorial changes. It never silently alters another person's work and presents the result as the original.\n\nIt keeps source material distinct from commentary. Nothing produced by WikiSubmission, its contributors, or its software is presented as scripture or as the words of Dr. Rashad Khalifa. A claim carries evidence suited to its nature, and no presentation manufactures certainty.",
        },
        {
          number: "6.2",
          title: "Corrections",
          text: "Errors are corrected without defensiveness or concealment. A significant factual, textual, mathematical, historical, or attribution correction leaves a public record of what changed and why. The ability to find and repair error is part of the commitment to truth.",
        },
        {
          number: "6.3",
          title: "Free access",
          text: "Core religious and educational resources remain free to all, without payment, donation, account, membership, or agreement with the organization. Optional products and services may charge reasonable fees, but payment never stands between a person and essential religious material.\n\nCore resources are not built around behavioral advertising or commercial pressure, and no sponsor, partner, or commercial relationship shapes a religious conclusion or educational content.",
        },
        {
          number: "6.4",
          title: "Open technology",
          text: "WikiSubmission uses technology to widen access, preserve knowledge, and reduce dependence on gatekeepers. Software it owns is released under open-source terms where that is compatible with security, privacy, licensing, sustainability, and the mission. Keeping a material system closed requires a documented organizational reason, never personal control or convenience.",
        },
        {
          number: "6.5",
          title: "Artificial intelligence",
          text: "Artificial intelligence may assist research, translation, accessibility, software, search, and education. A person remains answerable for what WikiSubmission publishes and for what its systems do, in proportion to the risk.\n\nAI output is never presented as scripture, as the words of Dr. Rashad Khalifa, or as a religious ruling. On a religious question, an AI system says no more than its sources support, shows those sources so that the reader can check them, and states uncertainty or disagreement where it exists. It must not flatter, manipulate, or cultivate dependence.\n\nAI-written or substantially AI-transformed religious material is identified as such wherever a reader could otherwise take it for an original source or for human scholarship, and it stays open to human correction.",
        },
        {
          number: "6.6",
          title: "Privacy",
          text: "WikiSubmission collects and keeps only the personal information its work, legal duties, security, or administration reasonably require, protects it in proportion to the risk, and never sells it.\n\nPrivate correspondence, personal disclosures, donor information, internal reports, and contributor identities are never used for leverage, retaliation, gossip, or religious pressure.",
        },
      ],
    },

    {
      number: 7,
      title: "Accountability, records, and continuity",
      sections: [
        {
          number: "7.1",
          title: "Raising concerns",
          text: "Anyone may report suspected fraud, misuse of assets, harassment, retaliation, serious dishonesty, abuse of authority, security misconduct, neglect of duty, or another material breach affecting WikiSubmission. A good-faith report is not misconduct, even when it is not substantiated.\n\nWikiSubmission prohibits retaliation against anyone for reporting in good faith, refusing an unlawful or improper instruction, taking part honestly in a review, or contacting lawful authorities.",
        },
        {
          number: "7.2",
          title: "Fair review and discipline",
          text: "No one materially implicated in a complaint controls its review. Serious allegations are evaluated impartially and in proportion, with an independent reviewer where appropriate. Action rests on reasonably established facts, and the person affected ordinarily receives notice of the allegations and a real opportunity to respond before a final decision. Privacy is respected, without a promise of secrecy that would defeat a fair review or a legal duty.\n\nSerious discipline is for fraud, theft, material misuse of assets, deliberate falsification, serious harassment, retaliation, abuse of confidential information, sabotage, grave breach of fiduciary duty, repeated refusal to perform essential duties after notice, or comparable misconduct. Sincere disagreement, criticism, a minority position, unpopularity, or the disfavor of an influential person is never cause.\n\nA board seat, an office, employment, a contract, a volunteer role, and technical access are distinct. Ending one does not end another without a separate decision, and a restriction is fitted to the actual risk.",
        },
        {
          number: "7.3",
          title: "Records",
          text: "WikiSubmission keeps accurate minutes, resolutions, governing documents, director and officer records, accounts, material contracts, conflict disclosures, and every other record that law or policy requires. Minutes record decisions, approvals, recusals, significant reservations, delegations, and emergency actions, without reproducing private discussion.\n\nThe board maintains a records-retention policy. No record relevant to an active complaint, investigation, audit, or legal dispute is destroyed because an ordinary retention period has run.",
        },
        {
          number: "7.4",
          title: "Transparency",
          text: "WikiSubmission publishes its current governing documents, its directors and principal officers, its legally required public filings, and meaningful information about its finances and major decisions, including a financial summary at least once a year.\n\nTransparency yields only to legitimate privacy, security, legal privilege, contractual confidentiality, and the protection of sensitive personal information.",
        },
        {
          number: "7.5",
          title: "Organizational property and access",
          text: "Domains, repositories, software and financial accounts, mailing lists, archives, credentials, licenses, datasets, and other essential assets are owned or controlled by WikiSubmission where reasonably possible. No one may withhold property, credentials, access, or records to force a vote, obtain payment, retaliate, or gain leverage.\n\nNo essential system should depend on one person's private account, memory, device, or goodwill. The organization maintains at least two independent authorized paths of access or recovery for each critical system where practical. Access follows responsibility and changes promptly when responsibility changes.\n\nThe ownership or license of significant contributed work is documented; participation alone transfers no rights. WikiSubmission honors open-source and content licenses, donor restrictions, contracts, and the rights of third parties, and gives contributors reasonable attribution.",
        },
        {
          number: "7.6",
          title: "Continuity and succession",
          text: "The board plans for WikiSubmission to continue through departure, illness, death, conflict, technical failure, or the loss of a vendor. Each year it reviews critical credentials, backups and their recovery, financial access, legal filings, insurance, key contracts, and the people responsible for each.\n\nThe board keeps in view people whose character, competence, and judgment it has observed over time as possible successors. Being so considered confers no right to a seat.",
        },
      ],
    },

    {
      number: 8,
      title: "Amendment, restructuring, and dissolution",
      sections: [
        {
          number: "8.1",
          title: "Amendments",
          text: "Any director may propose an amendment. The full text and a written explanation reach every director at least thirty days before final action. Adoption requires the approval of every current director entitled to vote, at least three directors in office, and any further approval that law or the articles of incorporation require. No amendment may be made indirectly through a policy, delegation, emergency action, or contract.\n\nThe board reviews these bylaws periodically, and after significant growth, legal change, restructuring, or experience that reveals a weakness, to see whether they still protect the mission in practice.",
        },
        {
          number: "8.2",
          title: "Amendments to the covenant",
          text: "An amendment to Article 1 requires sixty days' notice in place of thirty, at least two consultations separated by time for reflection, and a unanimous finding that it preserves, clarifies, or more faithfully expresses WikiSubmission's religious and charitable identity. Where it could affect the articles of incorporation, tax-exempt status, donor restrictions, or legal rights, the board first obtains legal advice.\n\nNo amendment may authorize private ownership of WikiSubmission, hereditary authority, personal religious supremacy, coercion of conscience, private benefit, or conduct incompatible with its charitable status.",
        },
        {
          number: "8.3",
          title: "Restructuring and merger",
          text: "Before creating voting membership, enlarging the board beyond Section 2.2, moving major governance functions to another entity, or making a comparable structural change, the board adopts a lawful plan that preserves Article 1, clear fiduciary responsibility, consultation, accountability, and continuity. Growth is no reason to concentrate authority in one person or to weaken a safeguard.\n\nA merger or a transfer of all or substantially all assets requires the approval of every director entitled to vote, at least three directors in office, and compliance with law and the articles of incorporation. Neither may be used to escape the covenant, enrich a private person, or place public religious resources under private control.",
        },
        {
          number: "8.4",
          title: "Dissolution",
          text: "Voluntary dissolution requires the approval of every director entitled to vote, at least three directors in office, and compliance with every applicable legal procedure.\n\nAfter lawful liabilities are paid or provided for and valid restrictions are honored, the remaining assets go, as the articles of incorporation and section 501(c)(3) require, to one or more qualifying organizations whose purposes are reasonably consistent with WikiSubmission's mission. None may be distributed for the private benefit of a director, donor, founder, contributor, or other private person.\n\nWhere lawful and practicable, the organization preserves public access to its educational works, archives, and openly licensed software after dissolution.",
        },
      ],
    },
  ],
};
