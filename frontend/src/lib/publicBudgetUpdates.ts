const dbmBudgetProposal = "https://www.dbm.gov.ph/index.php/management-2/4143-dbm-submits-7-2-t-2027-people-centered-budget-to-congress-puts-education-health-jobs-at-heart-of-marcos-administration-s-final-full-year-spending-plan";
const dbmBudgetLegislation = "https://www.dbm.gov.ph/index.php/management-2/4333-sec-kim-national-budget-undergoes-rigorous-scrutiny-checks-and-balances-before-becoming-law";
const gppbProcurement = "https://www.gppb.gov.ph/understanding-competitive-bidding-under-ra-12009/";

export const budgetPhases = [
  { id: "preparation", label: "Paghahanda", detail: "Bumubuo ang ehekutibo ng panukalang badyet." },
  { id: "legislation", label: "Pagdinig at pag-apruba", detail: "Sinusuri at pinagkakasunduan ng Kongreso ang panukala." },
  { id: "execution", label: "Pagpapatupad", detail: "Ginagamit ng mga ahensya ang aprubadong pondo." },
  { id: "accountability", label: "Pag-uulat at audit", detail: "Iniuulat at sinusuri kung saan napunta ang pondo." },
] as const;

export const nationalBudgetUpdate = {
  year: 2027,
  checkedOn: "2026-12-10",
  phase: "legislation",
  proposal: { amount: "₱7.2 trilyon", url: dbmBudgetProposal },
  next: "Target ng Senado ang huling botohan sa Dis. 10. Kasunod ang bicam, kung saan pagtutugmain ng Kamara at Senado ang kanilang mga bersyon.",
  url: "https://www.pna.gov.ph/article/senate-ready-to-stretch-2027-budget-bicam-talks-through-weekend",
} satisfies {
  year: number;
  checkedOn: string;
  phase: typeof budgetPhases[number]["id"];
  proposal: { amount: string; url: string };
  next: string;
  url: string;
};

export const budgetNews = [
  {
    date: "2026-12-09",
    source: "GMA News",
    title: "Idineklarang urgent ang panukalang badyet",
    summary: "Sa sertipikasyong ito, puwedeng gawin sa parehong araw ang mga pagbasa at pagboto sa Kongreso.",
    url: "https://www.gmanetwork.com/news/topstories/nation/1012115/marcos-certifies-2027-budget-bill-as-urgent/story/",
  },
  {
    date: "2026-12-08",
    source: "The Philippine Star",
    title: "Lumampas sa ikalawang pagbasa sa Senado",
    summary: "Inaprubahan sa ikalawang pagbasa noong Dis. 7 ang panukalang badyet para sa 2027.",
    url: "https://www.philstar.com/headlines/2026/12/08/2575425/budget-nears-senate-ok-p70-billion-pork-cuts-seen/amp/",
  },
  {
    date: "2026-12-07",
    source: "Philippine News Agency",
    title: "Target na simulan ang bicam sa Dis. 10",
    summary: "Maaaring umabot sa katapusan ng linggo ang pag-uusap ng Kamara at Senado.",
    url: nationalBudgetUpdate.url,
  },
];

export const budgetGlossary = [
  {
    title: "Ano ang procurement?",
    summary: "Proseso ng gobyerno sa pagbili ng produkto, pagkuha ng serbisyo, o pagpapagawa ng proyekto. Halimbawa, dito dumadaan ang pagbili ng rescue boat o pagpapagawa ng flood control.",
    evidence: "Sa award notice makikita kung sino ang napiling supplier. Sa mga rekord ng delivery at bayad malalaman kung naihatid at nabayaran na ang binili.",
    source: { label: "Gabay ng GPPB", url: gppbProcurement },
    related: { label: "Tingnan ang mga kontrata", url: "/infrastructure" },
  },
  {
    title: "Ano ang budget hearing?",
    summary: "Pagdinig kung saan tinatanong ng mga mambabatas ang mga ahensya tungkol sa hinihinging pondo at kung ano ang gagawin nila rito. Dito puwedeng humingi ng paliwanag tungkol sa gastos, iskedyul, at mga benepisyaryo.",
    evidence: "Hanapin ang iskedyul, mga dokumentong tinalakay, at rekord ng pagdinig para makita kung anong mga tanong ang nasagot.",
    source: { label: "Paliwanag ng DBM", url: dbmBudgetLegislation },
  },
  {
    title: "Ano ang panukala at aprubadong badyet?",
    summary: "Ang National Expenditure Program (NEP) ang panukala ng ehekutibo. Nagiging General Appropriations Act (GAA) ang budget bill kapag naisabatas ito. Makikita sa GAA kung magkano ang pinahintulutang gastusin.",
    evidence: "Puwedeng magbago ang halaga habang dinidinig ang panukala. Makikita sa mga ulat ng paggastos kung gaano na karami ang nagamit.",
    source: { label: "Gabay sa pambansang badyet ng DBM", url: dbmBudgetLegislation },
    related: { label: "Ihambing ang mga budget record", url: "/national-budget" },
  },
  {
    title: "Ano ang ibig sabihin ng mababang paggastos?",
    summary: "Minamarkahan dito ang lokal na pamahalaang gumastos ng mas mababa sa kalahati ng inilaan sa disaster programs sa parehong taon. Tinitingnan ang 70% program component ng disaster fund.",
    evidence: "Kung malaki ang pagitan ng inilaan at naiulat na ginastos, makatutulong ang plano ng proyekto, tala ng mga obligasyon, at ledger para malaman ang dahilan at aktuwal na balanse.",
    source: { label: "Saklaw at paraan ng pagsusuri", url: "/data-methods?tab=methods" },
  },
];

export const budgetCycleSource = "https://www.dbm.gov.ph/index.php/the-secretary-2/speeches/3799-the-national-budget-process-turning-plans-and-priorities-to-quality-public-services";
