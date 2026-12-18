/**
 * WikiSubmission bylaws.
 *
 * Article 1 is the foundation: what the organization is for and what it may never become. The
 * articles after it are the machinery that keeps it: the board, how it decides, who acts for
 * it, money, publications, accountability and amendment.
 *
 * A section is its rule in a sentence, then the points that follow from it, so the document can
 * be read by its heads and rules alone and a point can be cited by its letter (Section 2.3(b)).
 * A rule stands once, in the section that owns it.
 *
 * The text holds principles the board is sure of. A number, a deadline or a term is easy to add
 * later and hard to take out, so one goes in only once the board is confident of it; operating
 * detail belongs in a board policy. The text does not say that the law applies or that an act
 * must be lawful: that binds without being written, and a hedge on every rule hides the rule.
 */

export interface BylawSection {
  number: string;
  title: string;
  /** What the section establishes, in a sentence or two. */
  rule: string;
  /** What follows from the rule, each point lettered in order. */
  points: readonly string[];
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
          rule: "WikiSubmission's mission is to make the message of God freely accessible and examinable.",
          points: [
            "It is a facilitator, not an arbiter of truth. It presents the message with its sources, and each person verifies and decides for themselves.",
            "Its means are the infrastructure, tools, and resources, technical and creative, that put the message within a person's own reach.",
            "It is organized and operated exclusively for religious, educational, and charitable purposes within the meaning of section 501(c)(3) of the Internal Revenue Code.",
          ],
        },
        {
          number: "1.2",
          title: "God alone",
          rule: "WikiSubmission's foundation is Submission: devotion to God alone.",
          points: [
            "It recognizes the Quran as the complete source of religious guidance.",
            "It affirms the worship of God alone, belief in the Hereafter, a righteous life, and the religion of Abraham: the Contact Prayers, the obligatory charity, fasting during Ramadan, and pilgrimage for those able to perform it.",
            "Its work rests on Quran: The Final Testament, the English translation by Rashad Khalifa, and on the research into the Quran's mathematical structure published with it. It preserves this body of work and makes it accessible.",
            "No person or institution is an object of religious devotion here, and none stands in the place of God, the Quran, evidence, or individual conscience.",
            "The board has no authority to declare any person's standing before God.",
          ],
        },
        {
          number: "1.3",
          title: "Evidence and honesty",
          rule: "Conviction does not remove the duty to examine evidence honestly.",
          points: [
            "Sincere questioning, study, disagreement, and changes of understanding are protected.",
            "No reputation, office, wealth, or past contribution places a claim beyond examination.",
            "WikiSubmission states no more than its evidence supports, and says so where uncertainty or disagreement exists.",
            "It corrects its errors openly.",
          ],
        },
        {
          number: "1.4",
          title: "Freedom of conscience",
          rule: "Participation is voluntary. WikiSubmission persuades by evidence and leaves each person free to verify and to decide.",
          points: [
            "It never obtains agreement or obedience through threats, humiliation, retaliation, religious intimidation, or exclusion.",
            "It never uses private information or control of access as pressure.",
            "No one is pressured to give up a legal right, accept mistreatment, conceal wrongdoing, or affirm a religious conclusion in order to keep a role or access to its resources.",
            "Choosing what WikiSubmission publishes, lists, or promotes under its name is not such pressure. Declining to list or promote restricts no one's use of its resources and is no finding about any person's standing before God.",
          ],
        },
        {
          number: "1.5",
          title: "Stewardship, not ownership",
          rule: "WikiSubmission belongs to no founder, family, faction, donor, director, or generation.",
          points: [
            "Authority serves the mission, follows a defined responsibility, and ends when that responsibility ends.",
            "No one gains a permanent seat, a greater vote, an ownership interest, a right of succession, or a religious rank by founding, funding, building, or leading it.",
            "It must be able to continue without any particular person.",
            "It must not form around a personality, a family line, a private following, or a faction.",
          ],
        },
        {
          number: "1.6",
          title: "Consultation",
          rule: "WikiSubmission is governed by consultation and freely reached agreement, never by the domination of a majority.",
          points: [
            "Every director has equal standing.",
            "A dissenting director need not yield because the others are more numerous.",
            "No director may use dissent to extract an unrelated concession or a personal advantage.",
            "Article 3 says how the board decides.",
          ],
        },
        {
          number: "1.7",
          title: "Nonpartisanship",
          rule: "WikiSubmission takes no part in any political campaign for or against a candidate for public office.",
          points: [
            "People who serve it keep their civic freedoms when acting for themselves.",
            "Their personal views are not its positions.",
          ],
        },
        {
          number: "1.8",
          title: "Precedence",
          rule: "The articles of incorporation govern these bylaws, and these bylaws govern board policies.",
          points: [
            "Article 1 may be amended only under Section 8.2.",
            "No policy, delegation, emergency action, contract, or interpretation may do indirectly what these bylaws prohibit directly.",
          ],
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
          rule: "The board of directors governs WikiSubmission. There are no voting members.",
          points: [
            "Its powers, property, and affairs are directed by or under the authority of the board.",
            "Contributors, advisers, donors, users, and supporters gain no vote, ownership interest, or power to bind WikiSubmission.",
          ],
        },
        {
          number: "2.2",
          title: "Size and qualifications",
          rule: "The board has at least three directors and sets the number of its seats.",
          points: [
            "A director affirms Article 1, accepts the fiduciary duties of the seat, exercises independent judgment, and has the time to take part.",
            "Directors are chosen for character, judgment, competence, and willingness to consult and to serve.",
            "Wealth, popularity, technical control, family relationship, seniority, and religious reputation earn no seat.",
            "Directors need not share every interpretation. Each must be able to govern faithfully within Article 1.",
          ],
        },
        {
          number: "2.3",
          title: "Election",
          rule: "A director is elected by the agreement of every director in office, and serves until resignation or removal.",
          points: [
            "Each candidate is considered separately, after enough time and experience to judge the candidate's conduct, availability, and conflicts.",
            "A candidate receives these bylaws and accepts them in writing.",
          ],
        },
        {
          number: "2.4",
          title: "Duties of a director",
          rule: "A director acts in good faith, with the care of an ordinarily prudent person, and in what the director reasonably believes to be the best interests of WikiSubmission and its mission.",
          points: [
            "A director may rely in good faith on competent advice and reports. The decision and the responsibility for it stay personal.",
            "Directors do not vote by proxy.",
            "WikiSubmission may name its directors and officers and disclose their material conflicts and any compensation it pays them.",
            "A director's home address, personal contact details, and unrelated private matters stay private.",
          ],
        },
        {
          number: "2.5",
          title: "Resignation and vacancies",
          rule: "A director may resign by written notice, and the remaining directors fill a vacancy without unnecessary delay.",
          points: [
            "Absence, illness, or hardship does not by itself end a seat. The board first considers accommodation, leave, or an agreed transition.",
            "A sole remaining director may act only to restore a functioning board.",
            "No relative, executor, employee, donor, or associate succeeds to a seat.",
            "No private person acquires WikiSubmission's assets or governing rights because governance has lapsed.",
          ],
        },
        {
          number: "2.6",
          title: "Removal",
          rule: "A director may be removed only for substantial cause or for prolonged inability to perform the essential duties of the seat, and only after fair process.",
          points: [
            "Section 7.1 says what substantial cause is.",
            "The director receives written notice of the grounds and the proposed action, and a reasonable time and opportunity to respond before the decision.",
            "Where serious allegations are disputed, the board obtains an independent review of the facts before it decides.",
            "The affected director does not vote. Removal requires the agreement of every other director, and never of one alone.",
            "The board records the grounds, the effective date, and the transition.",
          ],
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
          rule: "Unless these bylaws say otherwise, the board acts only by the agreement of every director in office who is entitled to vote on the matter.",
          points: [
            "Agreement is given at a meeting or in writing. Silence, absence, and abstention are not agreement.",
            "The chair has no casting vote.",
            "A director may agree while asking that a reservation be recorded.",
            "A director does not vote on a matter in which the director has a conflict of interest, or on the director's own compensation or removal.",
            "Where a policy the board has adopted sets a standing default, such as a community listing that stands unless it is found to fall short, the board action is the departure from that default, and it requires the same agreement.",
          ],
        },
        {
          number: "3.2",
          title: "Good faith and disagreement",
          rule: "A proposal without full agreement is not approved, and no one may force approval because delay is inconvenient.",
          points: [
            "Each director explains material concerns honestly, listens, and separates principled objection from preference and personal interest.",
            "No director may use control of money, credentials, infrastructure, information, or timing to pressure another.",
            "No director may use the agreement rule in bad faith to gain a personal benefit, shield misconduct, retaliate, or disable the organization.",
            "When agreement is not reached, the board looks for the narrowest point of disagreement and considers revision, more evidence, a smaller or reversible step, or an impartial facilitator who advises and decides nothing.",
            "Until the board agrees otherwise, what it last approved stays in force. Officers serve until their successors are appointed, and WikiSubmission may meet its ordinary and necessary expenses at the level of the last approved budget.",
            "A failure to agree excuses no duty and no continuing harm, which the board keeps working to resolve.",
          ],
        },
        {
          number: "3.3",
          title: "Meetings",
          rule: "The board holds an annual meeting and meets as often as its work requires.",
          points: [
            "At the annual meeting the board appoints the officers, approves the budget, receives each director's conflict disclosures, and reviews continuity under Section 7.3.",
            "Any director may call a meeting, on reasonable notice to every director and with an agenda.",
            "Notice may be given electronically. A director waives it in writing or by attending without objection.",
            "A meeting may be held by any means through which all participating directors can hear one another.",
            "A director who is absent gives or withholds agreement in writing under Section 3.4.",
          ],
        },
        {
          number: "3.4",
          title: "Written action",
          rule: "The board may act without a meeting by the written consent of every director in office who is entitled to vote on the matter.",
          points: [
            "Electronic consent is valid when WikiSubmission can verify the director and preserve the record.",
          ],
        },
        {
          number: "3.5",
          title: "Emergency action",
          rule: "When delay would put people, charitable assets, data, systems, or essential operations at imminent material risk, a responsible officer may take the smallest necessary and reversible action to contain it.",
          points: [
            "The officer obtains a second authorized person's agreement when time allows, and promptly notifies every director.",
            "The board reviews the action as soon as practicable.",
            "A restriction ends when it is no longer needed or is replaced by an approved measure. A temporary restriction on a person is not a finding against them.",
            "Emergency authority may not be used to settle an ordinary disagreement, remove a director, amend a governing document, dissolve the organization, or transfer its essential assets.",
          ],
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
          rule: "Each year the board appoints a president, a secretary, and a treasurer, and may create other offices.",
          points: [
            "The president chairs the board, facilitates consultation, and follows up on decisions.",
            "The secretary keeps the notices, minutes, resolutions, and corporate records.",
            "The treasurer oversees the financial records, controls, reporting, and filings.",
            "An office carries its assigned duties and nothing more: no greater vote, religious rank, or ownership.",
            "The three offices are held by different people where practicable.",
            "Approval, recordkeeping, and custody are divided so that no one person controls every part of a material transaction.",
          ],
        },
        {
          number: "4.2",
          title: "Delegation and policies",
          rule: "The board may delegate defined work and may adopt policies for recurring matters. Neither transfers its responsibility.",
          points: [
            "A delegation names a project, area, recurring responsibility, or budget, and states its scope, its limits, any spending authority, and how it reports.",
            "Within a delegation, routine decisions need no further vote.",
            "A title or role confers no board vote and no power to bind WikiSubmission beyond what is expressly delegated.",
            "Policies cover matters such as finance, conflicts of interest, privacy, publication standards, and community listings.",
            "A policy must be consistent with these bylaws and may not alter Article 1 or a voting requirement.",
          ],
        },
        {
          number: "4.3",
          title: "Matters reserved to the board",
          rule: "Some decisions belong to the board alone. None may be delegated, divided into smaller transactions, or routed around the board.",
          points: [
            "The annual budget.",
            "The election or removal of directors, and the appointment of officers.",
            "Compensation of directors or officers.",
            "Borrowing, guarantees, and material transactions with related parties.",
            "Major new ventures and the disposition of essential assets.",
            "Material changes to official religious publications or organizational positions.",
            "Mergers, dissolution, and amendments to governing documents.",
          ],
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
          rule: "WikiSubmission's money, property, name, and other assets are held solely for its exempt purposes.",
          points: [
            "No part of its net earnings may inure to the benefit of any director, officer, donor, founder, contributor, or other private person.",
            "Reasonable compensation for services actually rendered and reimbursement of legitimate expenses are permitted.",
            "WikiSubmission makes no loans to its directors or officers.",
            "The board approves an annual budget and sets the fiscal year.",
            "WikiSubmission keeps accurate books and keeps its funds separate from any person's.",
            "More than one authorized person has independent sight of every material account.",
            "No one approves their own compensation or reimbursement.",
          ],
        },
        {
          number: "5.2",
          title: "Conflicts of interest",
          rule: "A director or officer with a conflict of interest discloses it and takes no part in the matter.",
          points: [
            "A conflict is any financial, family, business, romantic, or other personal interest that could reasonably impair judgment on a WikiSubmission matter.",
            "Disclosure is made on joining, each year, and whenever a conflict arises.",
            "Disagreement, criticism of leadership, a religious interpretation, friendship, or a report of wrongdoing is not by itself a conflict.",
            "A conflicted person leaves both the deliberation and the decision, except to answer questions from the other directors.",
            "Where too few disinterested directors remain to judge the matter reliably, the board obtains independent advice before it acts.",
            "A transaction with a director, an officer, their close family, or a related business must be fair to WikiSubmission and serve its purposes. The record names the relationship, the comparisons considered, and the basis for finding the terms reasonable.",
          ],
        },
        {
          number: "5.3",
          title: "Compensation",
          rule: "Directors are not paid for board service.",
          points: [
            "A director may be paid for separate and necessary work if the arrangement is reasonable, documented in advance, and approved without that director.",
            "All compensation reflects actual services and is reasonable for the work, the market, and WikiSubmission's resources.",
          ],
        },
        {
          number: "5.4",
          title: "Donations",
          rule: "A donation buys no authority, influence, appointment, favorable publication, or say over WikiSubmission's conclusions.",
          points: [
            "WikiSubmission honors the restrictions it accepts.",
            "It may decline or return a gift whose conditions conflict with the mission, create private benefit, or compromise its independence.",
          ],
        },
        {
          number: "5.5",
          title: "Ventures and separate entities",
          rule: "WikiSubmission may operate, own, license, or join ventures that advance its purposes.",
          points: [
            "Revenue alone does not make an activity consistent with those purposes.",
            "A material commitment with a separate entity is made in an enforceable written agreement.",
            "No separate entity may be used to evade a restriction that binds WikiSubmission.",
          ],
        },
        {
          number: "5.6",
          title: "Indemnification and insurance",
          rule: "WikiSubmission indemnifies a current or former director or officer against liability and reasonable expenses incurred because of that service.",
          points: [
            "The person must have acted in good faith and in a manner reasonably believed to be in WikiSubmission's best interests.",
            "Conduct that was fraudulent, knowingly unlawful, or for improper personal benefit is not indemnified.",
            "Each request is decided by directors with no interest in the matter.",
            "The board may advance expenses against a written undertaking to repay them, and may purchase insurance for directors, officers, and volunteers.",
          ],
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
          rule: "WikiSubmission keeps what it publishes traceable to its source, and keeps sources distinct from commentary.",
          points: [
            "Where practicable it records the source, author, edition, date, permissions, and any material editorial change.",
            "Scripture, each author's work, historical material, and WikiSubmission's own commentary are kept clearly distinct.",
            "It never silently alters another person's work.",
            "Nothing made by WikiSubmission, its contributors, or its software is presented as scripture or as another person's words.",
            "A significant correction leaves a public record of what changed and why.",
          ],
        },
        {
          number: "6.2",
          title: "Free and open access",
          rule: "Core religious and educational resources remain free to all, without payment, donation, account, or agreement with the organization.",
          points: [
            "Optional products and services may charge reasonable fees. Payment never stands between a person and essential religious material.",
            "No advertiser, sponsor, or commercial relationship shapes a religious conclusion.",
            "Software WikiSubmission owns is released under open-source terms where that is compatible with security, privacy, licensing, and the mission.",
            "Keeping a material system closed requires a documented organizational reason, never personal control.",
          ],
        },
        {
          number: "6.3",
          title: "Artificial intelligence",
          rule: "A person remains answerable for what WikiSubmission publishes and for what its systems do, artificial intelligence included.",
          points: [
            "AI output is never presented as scripture, as another person's words, or as a religious ruling.",
            "On a religious question, an AI system says no more than its sources support, shows those sources so that the reader can check them, and states uncertainty where it exists.",
            "AI-written religious material is identified as such wherever a reader could take it for an original source or for human scholarship.",
          ],
        },
        {
          number: "6.4",
          title: "Privacy",
          rule: "WikiSubmission collects and keeps only the personal information its work reasonably requires, and never sells it.",
          points: [
            "It protects that information in proportion to the risk.",
            "Private correspondence, personal disclosures, donor information, and contributor identities are never used for leverage, retaliation, or religious pressure.",
          ],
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
          rule: "Anyone may report suspected wrongdoing affecting WikiSubmission, and no one is punished for a report made in good faith.",
          points: [
            "A good-faith report is not misconduct even when it is not substantiated.",
            "Retaliation is prohibited against anyone who reports in good faith, refuses an improper instruction, takes part honestly in a review, or contacts the authorities.",
            "No one implicated in a complaint controls its review.",
            "Action rests on reasonably established facts. The person affected receives notice of the allegations and a real opportunity to respond before a final decision.",
            "Substantial cause is fraud, theft, material misuse of assets, deliberate falsification, serious harassment, retaliation, abuse of confidential information, sabotage, grave breach of fiduciary duty, repeated refusal to perform essential duties after notice, bad-faith use of the agreement rule as Section 3.2 describes it, or comparable misconduct.",
            "Sincere disagreement, criticism, a minority position, or the disfavor of an influential person is never cause.",
            "A board seat, an office, employment, a volunteer role, and technical access are distinct. Ending one does not end another without a separate decision.",
          ],
        },
        {
          number: "7.2",
          title: "Records and transparency",
          rule: "WikiSubmission keeps accurate records and publishes how it is governed and funded.",
          points: [
            "It keeps minutes, resolutions, governing documents, accounts, material contracts, and conflict disclosures.",
            "Minutes record decisions, recusals, significant reservations, delegations, and emergency actions.",
            "No record relevant to an active complaint, investigation, audit, or legal dispute is destroyed.",
            "It publishes its current governing documents, its directors and principal officers, its public filings, and meaningful information about its finances.",
            "Transparency yields only to legitimate privacy, security, legal privilege, and contractual confidentiality.",
          ],
        },
        {
          number: "7.3",
          title: "Property, access, and continuity",
          rule: "Everything WikiSubmission depends on is owned or controlled by WikiSubmission, and no essential system rests on one person.",
          points: [
            "This covers domains, repositories, financial and software accounts, mailing lists, archives, credentials, and licenses.",
            "No one may withhold property, credentials, access, or records to force a vote, obtain payment, retaliate, or gain leverage.",
            "Access changes promptly when responsibility changes.",
            "Each critical system has more than one authorized path of access or recovery where practicable.",
            "The board keeps critical credentials, backups, financial access, and filings under review, and knows who is responsible for each.",
            "The ownership or license of significant contributed work is documented. Participation alone transfers no rights.",
          ],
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
          rule: "These bylaws are amended by the agreement of every director entitled to vote, and only while the board has at least three directors.",
          points: [
            "Any director may propose an amendment.",
            "Its full text and a written explanation reach every director with enough time to weigh them before final action.",
          ],
        },
        {
          number: "8.2",
          title: "Amendments to Article 1",
          rule: "Article 1 is amended only to preserve, clarify, or more faithfully express WikiSubmission's religious and charitable identity.",
          points: [
            "The board must find this unanimously.",
            "It gives longer notice than for another amendment, and consults more than once with time for reflection between.",
            "No amendment may authorize private ownership of WikiSubmission, hereditary authority, personal religious supremacy, coercion of conscience, private benefit, or conduct incompatible with its charitable status.",
          ],
        },
        {
          number: "8.3",
          title: "Restructuring and dissolution",
          rule: "Creating voting membership, a merger, a transfer of all or substantially all assets, and voluntary dissolution each require the agreement of every director entitled to vote, and only while the board has at least three directors.",
          points: [
            "None may be used to escape Article 1, enrich a private person, or place public religious resources under private control.",
            "On dissolution, after liabilities are paid and restrictions are honored, the remaining assets go to one or more organizations exempt under section 501(c)(3) whose purposes are consistent with WikiSubmission's mission.",
            "No asset is distributed for the private benefit of any person.",
            "Where practicable, public access to WikiSubmission's works, archives, and openly licensed software is preserved.",
          ],
        },
      ],
    },
  ],
};
