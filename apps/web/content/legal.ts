import { site } from "@ws/site";
import type { Document } from "./document";

/* Policies describe current behavior; update them when data flows or permissions change. */

export const TERMS: Document = {
  file: "apps/web/content/legal.ts",
  title: "Terms of service",
  description:
    "The terms for using WikiSubmission's website, apps, and AI, including accounts, submissions, and the reuse of material.",
  updated: "2026-12-23",
  summary:
    "WikiSubmission is a nonprofit. Its website, apps, and AI are free to use, on these terms.",
  sections: [
    {
      title: "Using the service",
      paragraphs: [
        "Reading needs no account. By using the site, the apps, or the AI, you agree to these terms. Do not use them to harm others, break the law, or interfere with the service, and do not get around its limits or automate requests that strain it.",
      ],
    },
    {
      title: "Accounts",
      paragraphs: [
        "Sign-in is through Apple or Google, or a passkey you add to your account. Keep your account to yourself and tell us if you suspect misuse. We may limit or suspend access to protect people or the service. Accounts and the AI are not for children under 13.",
      ],
    },
    {
      title: "AI answers",
      paragraphs: [
        "The AI writes from our library and cites what it used. An answer is a reading of the text, not the text, and not the words of Dr. Rashad Khalifa. It can be wrong. Check it against the verses before relying on it. It is not medical, legal, or financial advice.",
      ],
    },
    {
      title: "What you submit",
      paragraphs: [
        "Submit only what you have the right to share, and nothing confidential. You keep your rights. You give us the permission needed to run the feature you used, and no more. Ask us to remove something and we will, as far as the law and the integrity of the record allow.",
      ],
    },
    {
      title: "Rights and reuse",
      paragraphs: [
        `Our software is open source under the license in its repository. The translations, books, recordings, and other works on the site keep their own rights; [Rights and credits](${site.rights}) says who holds what and how it may be shared. Tell us if something here infringes yours.`,
      ],
    },
    {
      id: "studio",
      title: "Studio files",
      paragraphs: [
        `Each file in [Studio](${site.studio}) says how you may use it: freely, with credit, or only after asking. You may alter it for your own project on those terms. With credit, name whom the file credits. To ask, write to ${site.contact}.`,
      ],
    },
    {
      title: "Our responsibility",
      paragraphs: [
        "The service is provided as available, without warranties beyond what the law requires. We are not liable for indirect losses, to the extent the law allows. Nothing here removes rights you cannot waive. Sites we link to have their own terms.",
      ],
    },
    {
      title: "Changes and contact",
      paragraphs: [
        `We date these terms when they change and give notice of material changes where we can. Questions go to ${site.contact}.`,
      ],
    },
  ],
};

export const PRIVACY: Document = {
  file: "apps/web/content/legal.ts",
  title: "Privacy policy",
  description:
    "What WikiSubmission collects when you read, ask the AI, sign in, or join a community, who it reaches, and how to see, correct, or delete it.",
  updated: "2026-12-21",
  summary:
    "You can read and search without an account. We don’t show ads, sell your information, or track you across other companies’ apps and websites.",
  sections: [
    {
      title: "Reading",
      paragraphs: [
        "Your browser sends the ordinary request information any website receives. Cookies and browser storage hold your preferences and your sign-in; clearing them resets the site and may sign you out. Country flags load from flagcdn.com, which receives the same request information. When something on the site fails, a report of the error goes to Sentry: what failed, the page's address, and your browser and system, with nothing from your account.",
      ],
    },
    {
      title: "App use",
      paragraphs: [
        "To keep your app activity out of our daily totals, go to History and choose Pause History. If you’re signed in, this choice follows your account. If you’re signed out, it applies to this device.",
        "With history on, we estimate how many devices use the app by counting the first time you open or return to it online each day. Your device remembers the last day it counted. It sends only whether you use iOS or Android, whether you’re signed in, and the number of days since the last count. A gap of more than 30 days counts the same as a first visit.",
        "We also count how many devices are used to read, search or play audio. Each activity counts once a day per app installation. The app sends the type of activity, whether you use iOS or Android and whether you’re signed in. It remembers the last day it counted each activity.",
        "These reports include no account or device ID, page titles, search words or recording details. We keep only totals. Pausing or clearing history leaves earlier totals in place.",
        "Separately, we use saved account history to count readers, reading visits, visits with audio, and searches in the apps. The dashboard shows totals without names, pages, or search terms.",
      ],
    },
    {
      title: "History",
      paragraphs: [
        "So you can find your way back, we keep a history of what you read and search: each sura, verse, appendix, or Library work you look at for more than a moment, with when, for how long, how far you got, and whether you listened to it, and each search you run, with the result you opened from it. Without an account, your history stays in your browser or on your phone, and moves to your account when you sign in. Signed in, it is kept with your account so it follows you to every device. No one else can read it, our staff included. It is not used for advertising or to train AI, and it is not shared.",
        "When you pause History, we stop saving new reading visits and searches until you resume. In History, you can forget one entry, the last hour, today, or everything. What you forget is gone from the site at once and from our database backups within 35 days. We keep your latest 50,000 readings and 10,000 searches, and closing your account deletes all of it.",
      ],
    },
    {
      title: "Prayer times and fasting",
      paragraphs: [
        "The prayer times and fasting need no account. Finding a city on the site sends what you type to Google Maps; in the app, it goes to Apple. On the site and in the app you can instead use your location. With your permission, your device finds a position and Google Maps names the city on the site, or Apple in the app. We request a coarse position, though your device may return a more accurate one. If you choose to follow your location, we check again while you use the site or app to keep the city current. Without an account, the city you choose stays in your browser. Signed in, your account keeps the city's name, coordinates and time zone, so your times follow you to every device and your dashboard; a city chosen in your browser before you signed in moves to your account and leaves the browser. No one else can read it, our staff included. Remove deletes it. Location is used only with your permission. The app also uses it while the Qibla compass is open to find true north. We keep no history of places.",
      ],
    },
    {
      title: "Notifications",
      paragraphs: [
        "Notifications are off until you turn them on. When you do, we keep the address your phone or browser gives us for them, the app's version, its language and clock, and a short name for the device, such as iPhone or Safari on Mac. Your reminders are read for the city your account keeps; without an account, a device that takes them keeps its own city with us. Apple, Google or your browser's maker carries each notification, so we never put your name or your city in one: only a prayer's name and time, or the day's words. Remove a device, sign out in a browser, take back its permission, or turn notifications off on the device, and we forget its address; we also forget it when the push service tells us it no longer exists. We keep a record of what was sent for 30 days, and forget a device we have not heard from in 180.",
        "We email announcements about the site and the nonprofit to your account's address unless you turn them off. In your notifications you can also ask for the day's verse each morning, your prayer times, and fasting reminders by email. Every email ends with a link to a page where you turn each kind on or off, with no sign-in. Amazon Web Services delivers them. For 180 days we keep a record of each email and whether it was sent.",
      ],
    },
    {
      title: "Asking the AI",
      paragraphs: [
        "When you ask a question, we send it to Anthropic with the earlier messages in the chat and the passages the answer draws on. Anthropic's Claude models write the answers and the search overviews. Your questions and searches also go to OpenAI, which we use to find matching passages. Both companies keep their own records, so leave private details out of what you ask.",
        "When you are signed in, we save your chats to your account: your questions, the answers, and when each was written. They stay until you remove them or close your account. You can remove one from your chat history, and download or remove them all in your account settings. A removed chat is gone from the site at once and from our database backups within 35 days.",
        "Without an account, a chat stays in your browser until you start a new one, and we keep no copy unless you share it. If you sign in later, that chat is saved only if you choose Save this chat.",
        "Only you see your chats on the site. Our team does not read them, except as needed to keep the service running or when the law requires it. We do not use your chats to train AI or keep memories from them.",
        "If you share a chat, anyone with the link can read it, up to where you shared it, without signing in. Stop sharing takes the link away. A chat shared without an account is kept for 30 days, then its link expires and our copy is removed.",
        "To keep the AI within its daily limits, we count the messages each account sends. Without an account, we keep the count under a keyed hash of your network address, not the address itself.",
        "Some answers draw on Library material that only our team can read. If your account loses that access, those answers are held back from you.",
      ],
    },
    {
      title: "Accounts",
      paragraphs: [
        "You sign in through Apple or Google, or with a passkey you add once signed in. Apple or Google share the name, email, and picture you allow. A passkey stays on your device; we keep its public key, its name, and when it was added and last used. We keep these with your account, along with its role, your sign-in records, a bio if you write one, and the bookmarks you keep with their notes, which only you can read. You and our developers and administrators can see your profile. They also see your devices, your notification choices, the emails sent to you, and how much of the AI's daily allowance you used, to run and repair the service. If you hold a role on our team, your name, picture, bio, role, and community are shown to the people who help run the site (contributors and above). You can also upload a profile picture. Replaced pictures and deleted accounts' pictures are removed by scheduled cleanup, with retries if storage is unavailable; the next successful daily offsite copy also removes those files. Database backups expire within 35 days. We never see your password.",
      ],
    },
    {
      title: "Religion and community",
      paragraphs: [
        "Giving your religion is optional. You choose it in your own word, and we keep it with the date you last gave it. We keep it because a community on the site is for Submitters: joining one asks that your religion is Submitter. You can remove it at any time from your profile, which also takes you out of your community. Only you and our developers and administrators can see it; it is not published or shown to other members. The community you choose is kept with your account and seen by you and our developers and administrators. If you are on our team, the people who help run the site see it on your team card.",
      ],
    },
    {
      title: "Contact persons",
      paragraphs: [
        "A community's public page lists its contact persons by the name given for them, with the phone, email, Instagram, and Discord given for them, so readers can reach them. A name can be given in a shorter form, such as a first name and last initial. Our contributors keep these entries. Ask us to change or remove one.",
      ],
    },
    {
      title: "Sharing",
      paragraphs: [
        "We do not sell personal information or use it for advertising. It reaches the providers that run the site and its AI, only as needed to do so. Our servers are in Germany; our providers may process it in the United States and elsewhere. We disclose information when the law requires it or to protect people and the service.",
      ],
    },
    {
      title: "Your choices",
      paragraphs: [
        `Delete your account, and everything kept with it, from your account settings on the site or Settings in the app. Email ${site.contact} to see, correct, or delete your information. We may keep what the law or the service's security requires, and will say so.`,
      ],
    },
    {
      title: "Children and changes",
      paragraphs: [
        "Accounts and the AI are not for children under 13. We date this policy when it changes and give notice of material changes where we can.",
      ],
    },
  ],
};

/**
 * Who holds what the site publishes, who made it, and how it may be shared. The facts it states
 * about the Quran's translation and the works we host are the organization's position; a change
 * to that position is a change here, dated. The translators' names are not written here: they
 * are the Library's credits on the International shelf, which the page reads and lists.
 */
export const RIGHTS: Document = {
  file: "apps/web/content/legal.ts",
  title: "Rights and credits",
  description:
    "Who holds the rights to what WikiSubmission publishes, who translated the Quran into each language, and how the material may be shared.",
  updated: "2026-12-23",
  summary:
    "WikiSubmission publishes the Quran in the translation of Dr. Rashad Khalifa, the writings and recordings of the community that grew around it, and translations of the Quran into other languages. This page says who holds what, who made it, and what you may do with it.",
  sections: [
    {
      title: "The Quran and its translation",
      paragraphs: [
        "Quran: The Final Testament is the English translation of Dr. Rashad Khalifa (1935 to 1990), first published by Islamic Productions in Tucson, Arizona, with its sura titles, subtitles, footnotes, introduction and appendices. We reproduce it as published, correct our copy against the printed editions, and never alter the translation's words. The translation is his work; it is not ours, and we are not its publisher.",
        "We publish it in the belief that its translator meant it to reach everyone, and that sharing it whole, credited and unsold honors that. If you hold rights in it and see it differently, write to us and we will answer.",
        "The Arabic text of the Quran is not subject to copyright.",
      ],
    },
    {
      title: "Translations into other languages",
      id: "translations",
      paragraphs: [
        "The Quran in other languages on this site is translated from Dr. Khalifa's English by the people and groups named below, each with the language they translated. Most come from editions those translators published themselves, whose text the site holds, corrects and credits; their own editions remain the reference. A translator keeps the rights to their translation. Where the translator named is a machine, the text is a machine translation of the English edition that no translator has yet reviewed, and it is offered as such. The list is the Library's record and changes as translations are added, reviewed or corrected.",
      ],
    },
    {
      title: "What we host",
      paragraphs: [
        "The Library holds books, newsletters, sermons, programs and recordings made by Dr. Khalifa, by Masjid Tucson and by others in the community, and links to where they were published. Each work's page names who made it and where it came from. We host copies so they stay available, and we take a work down or correct its credit when the person who made it asks. Write to us with the work's address.",
      ],
    },
    {
      title: "What is ours",
      paragraphs: [
        "The site, the apps and their software are open source under the license in our repository. What we write ourselves, the descriptions, the overviews and the guides, and the typesetting of the editions we make, such as the PDFs, belong to WikiSubmission and may be shared with credit and without charge. Answers written by the AI are readings of the texts it cites and carry no rights of their own.",
      ],
    },
    {
      title: "Sharing the material",
      paragraphs: [
        "You may read, print, copy and share the Quran and the works we host, whole and unchanged, with their credits, and without charging for them. Quote with the reference, such as 2:62, or the work's title and author. Do not present a translation as another's, change its words, or sell what is here. Reuse in a product, a publication or a service that is sold needs the permission of whoever holds the rights to that work, which is seldom us.",
        `The files in [Studio](${site.studio}) are the exception to keeping a work unchanged. You may alter them for your own project, on the terms each file gives.`,
      ],
    },
    {
      title: "Names and marks",
      paragraphs: [
        "WikiSubmission is the name of the organization and its site and apps. Masjid Tucson, the Submitters Perspective and the other names of the works are their owners'. We use them to credit, never to imply that they publish or endorse this site.",
      ],
    },
    {
      title: "Questions and requests",
      paragraphs: [
        `Write to ${site.contact} to claim a credit, correct one, ask about a reuse, or ask that something be taken down. We date this page when its text changes.`,
      ],
    },
  ],
};

/**
 * What a community listed on the communities pages is held to: open to a newcomer, good to the
 * people who reach out, and devoted to God alone, with the directors' unanimous agreement needed
 * to find that one falls short.
 */
export const LISTINGS: Document = {
  file: "apps/web/content/legal.ts",
  title: "Listing standard",
  description:
    "What WikiSubmission asks of a community before listing it: an open door, a good welcome, devotion to God alone, and how the directors decide.",
  updated: "2026-12-16",
  summary:
    "The communities pages are a directory we choose to keep, not an endorsement. A community is listed because it is open, welcomes people well, and is devoted to God alone. This page says what that means and how we decide.",
  sections: [
    {
      title: "Why there is a standard",
      paragraphs: [
        "A listing points a person toward people they have never met. Often it is their first meeting with other Submitters. We want that meeting to go well wherever in the world it happens, so we list the communities that make it so, not every community there is.",
        "The standard is one and the same for a community that gathers in a place and a group that meets online.",
        "A listing is still not an endorsement. The people who keep it give its details, and we show them as given. WikiSubmission does not represent a listing, speak for it, or answer for what its people say or do. Verify for yourself, as 17:36 asks.",
      ],
    },
    {
      title: "An open door",
      paragraphs: [
        "A listed community can be found and joined by someone who knows no one in it. The way in is shown on the listing, and it leads to the community itself: the place and time it gathers, the link to its group, or a person who answers for it.",
        "Nobody has to be vouched for, questioned, or approved by a third party first. A step that only slows a newcomer down does not belong on a listing.",
        "An open door is the rule, and a community may have good reason to keep part of itself closed: a room for its own members, for one, or an address held back for its people's safety. What matters is that a newcomer still has a plain way to reach the community.",
      ],
    },
    {
      title: "A good welcome",
      paragraphs: [
        "This is the heart of the standard. Whoever reaches out is answered with courtesy, patience, and fairness, whatever they know, believe, or ask.",
        "Nothing is asked in return: no payment, no loyalty to a person, and no agreement with a conclusion. A newcomer who decides a community is not for them leaves on good terms.",
        "No one is harassed, threatened, shamed, or made a target, and no one hears a call to violence or hatred against any person or group.",
        "We are not in the room, and we cannot measure a welcome. We say this so that every community listed here knows what its listing stands for.",
      ],
    },
    {
      title: "Belief",
      paragraphs: [
        "The directory is for communities devoted to God alone. Three things are common ground for every listing: God alone, the Last Day, and a righteous life.",
        "Where a listing describes what a community practices, the description is in keeping with the religion as Dr. Rashad Khalifa presented it. Communities differ in details, and we do not compare them point by point. A listing that sets itself against that presentation is outside the directory's purpose.",
        "We do not rule on interpretation, and a listing is no statement about anyone's standing before God.",
      ],
    },
    {
      title: "How we decide",
      paragraphs: [
        "The directors of WikiSubmission decide, and only by this standard. Who a community's people are, where it is, how large it is, what it is tied to, and what a director thinks of it have no part in the decision. A director with a tie to the community takes no part.",
        "The decision is whether a community appears here, and nothing more. We do not tell a community how to run, who leads it, or what it teaches, and being listed puts it under no one's direction.",
        "The directors read a listing in its best light, and an unclear case is decided for the community. A community is turned down or taken off under this standard only when every director entitled to vote agrees that it falls short. If they do not all agree, the community is listed.",
        "Before a listing is taken off, we write to its contact with the reason and what it rests on, and give them a fair time to answer. A community may ask again once what was found has changed.",
      ],
    },
    {
      title: "Keeping a listing",
      id: "grounds",
      paragraphs: [
        "A listing depends on a contact: a Submitter who agreed to be named, whose details are accurate, and who answers. A contact is taken off at their own request, when their details prove false, or when they no longer answer. A community with another contact stays listed.",
        "A contact is also taken off for a public call to violence or hatred, for harassing or threatening someone who reached out through the listing, or after a court's finding of violence or abuse. We act on a record: the statement, the messages, the finding.",
      ],
    },
    {
      title: "What we leave alone",
      paragraphs: [
        "We do not monitor communities, collect opinions of anyone's character, or settle disputes between Submitters. We do not weigh a reputation or anything from before a listing was made. We act on what a listing says and on a record sent to us.",
      ],
    },
    {
      title: "Listings we know",
      paragraphs: [
        "Every listing's page says that WikiSubmission does not represent it. The line is left off only for a listing WikiSubmission runs or knows firsthand, and that listing is held to the same standard.",
      ],
    },
    {
      title: "Writing to us",
      paragraphs: [
        `Send a record, a correction, or a request to ${site.contact}. We date this page when its text changes.`,
      ],
    },
  ],
};
