// @ts-check
// Noms de famille courants, par groupe de langues (mêmes groupes que les prénoms). Servent aux raccourcis sans
// voyelles (Matzer → MTZR) et aux sigles d'initiales.

/** @type {Record<import("./firstNames.js").NameGroup, string[]>} */
export const LAST_NAMES_BY_GROUP = {
  fr: ["Martin", "Bernard", "Dubois", "Durand", "Lefebvre", "Moreau", "Laurent", "Girard", "Bonnet", "Mercier", "Fournier",
    "Lambert", "Fontaine", "Rousseau", "Vincent", "Faure", "Garnier", "Chevalier", "Perrin", "Morel", "Mathieu"],
  en: ["Smith", "Jones", "Taylor", "Brown", "Walker", "Wright", "Thompson", "Robinson", "Hughes", "Turner", "Parker",
    "Mitchell", "Carter", "Baxter", "Fletcher", "Spencer", "Hunter", "Walsh", "Murphy", "Kelly", "Doyle"],
  es: ["Garcia", "Martinez", "Lopez", "Sanchez", "Perez", "Gomez", "Ruiz", "Morales", "Navarro", "Romero", "Herrera",
    "Fernandez", "Rodriguez", "Torres", "Vargas", "Castro", "Mendoza", "Rojas"],
  pt: ["Silva", "Santos", "Oliveira", "Souza", "Ferreira", "Costa", "Pereira", "Almeida", "Carvalho", "Ribeiro",
    "Martins", "Barbosa", "Rocha", "Cardoso", "Teixeira", "Moreira"],
  de: ["Schmidt", "Schneider", "Fischer", "Weber", "Becker", "Wagner", "Hoffmann", "Krause", "Brandt", "Matzer", "Kranz",
    "Muller", "Keller", "Richter", "Winter", "Vogel"],
  nl: ["Jansen", "DeVries", "Visser", "Smit", "Bakker", "Mertens", "Peeters", "Claes", "Wouters", "Mulder", "Dekker",
    "Vermeer", "Kuipers", "Jacobs"],
  nordic: ["Hansen", "Nielsen", "Larsen", "Lindqvist", "Berg", "Holm", "Strand", "Virtanen", "Korhonen", "Nieminen",
    "Karlsson", "Lindberg", "Olsen", "Makinen", "Dahl"],
  it: ["Rossi", "Russo", "Ferrari", "Bianchi", "Romano", "Ricci", "Marino", "Greco", "Bruno", "Conti", "Moretti",
    "Barbieri", "Lombardi", "Mancini", "Galli"],
  east: ["Kowalski", "Nowak", "Wisniewski", "Horvath", "Nagy", "Popescu", "Ivanov", "Petrov", "Volkov", "Novak",
    "Kaminski", "Zielinski", "Kovacs", "Morozov", "Markovic"],
  ar: ["Alharbi", "Alqahtani", "Alotaibi", "Alshammari", "Aldossary", "Alzahrani", "Benali", "Haddad", "Mansour",
    "Alghamdi", "Almutairi", "Bennani", "Saidi", "Khalil", "Darwish", "Zeroual"],
  jp: ["Tanaka", "Suzuki", "Takahashi", "Watanabe", "Yamamoto", "Nakamura", "Kobayashi", "Kato", "Matsuda", "Yoshida",
    "Sasaki", "Shimizu", "Fujita", "Okada", "Hasegawa", "Mori"],
  kr: ["Kim", "Park", "Choi", "Jung", "Kang", "Hwang", "Kwon", "Song", "Shin", "Jang", "Yoon", "Hong", "Baek", "Moon"],
  sea: ["Nguyen", "Tran", "Pham", "Santoso", "Wijaya", "Tan", "Lim", "Wong", "Hidayat", "Rahman", "Saputra", "Sharma",
    "Kumar", "Singh", "Reyes", "Bautista"],
  afrwest: ["Diallo", "Traore", "Ndiaye", "Diop", "Coulibaly", "Keita", "Kone", "Ouattara", "Cisse", "Camara", "Sarr",
    "Gueye", "Kouassi", "Mbemba", "Tchamba", "Ngannou"],
  afreng: ["Okafor", "Adeyemi", "Balogun", "Okonkwo", "Mensah", "Boateng", "Owusu", "Asante", "Adebayo", "Nwosu",
    "Danjuma", "Osei"],
  afreast: ["Kamau", "Otieno", "Mwangi", "Wanjala", "Kiprop", "Mutua", "Kimani", "Odhiambo", "Mushi", "Tesfaye"],
  afrsouth: ["Dlamini", "Nkosi", "Mokoena", "Ndlovu", "Khumalo", "Botha", "Pretorius", "Naidoo", "Venter", "Mahlangu",
    "Moyo", "Sithole", "Kruger", "Fourie"],
};

export const LAST_NAMES = Object.values(LAST_NAMES_BY_GROUP).flat();
