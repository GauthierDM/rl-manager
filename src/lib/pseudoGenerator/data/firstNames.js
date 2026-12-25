// @ts-check
// Prénoms courants par groupe de langues (sources : listes de prénoms les plus donnés 2005-2015 par pays,
// INSEE, ONS, SSA, IBGE, Statistik Austria, CBS, etc. ; transcriptions latines usuelles pour l'arabe, le japonais, le coréen).
// Ces prénoms servent de matière première : ils sont presque toujours coupés ou stylisés avant d'être utilisés.

/** @typedef {"fr"|"en"|"es"|"pt"|"de"|"nl"|"nordic"|"it"|"east"|"ar"|"jp"|"kr"|"sea"|"afrwest"|"afreng"|"afreast"|"afrsouth"} NameGroup */

/** @type {Record<NameGroup, string[]>} */
export const FIRST_NAMES = {
  fr: [
    "Lucas", "Hugo", "Louis", "Nathan", "Enzo", "Mathis", "Maxime", "Thomas", "Theo", "Tom", "Clement", "Antoine",
    "Alexandre", "Quentin", "Romain", "Kylian", "Noah", "Jules", "Gabriel", "Arthur", "Raphael", "Adam", "Ethan",
    "Paul", "Victor", "Baptiste", "Valentin", "Corentin", "Florian", "Kevin", "Dylan", "Axel", "Evan", "Mael",
    "Timeo", "Sacha", "Matteo", "Nolan", "Bastien", "Alexis", "Benjamin", "Damien", "Julien", "Simon", "Samuel",
    "Yanis", "Rayan", "Ilyes", "Mehdi", "Sofiane", "Amine", "Loic", "Gaetan", "Remi", "Aurelien", "Killian",
    "Esteban", "Titouan", "Malo", "Tristan", "Leandre", "Gauthier", "Matheo", "Lenny", "Kenzo", "Ewen", "Erwan",
  ],
  en: [
    "Jack", "Oliver", "Harry", "George", "Charlie", "Jacob", "Alfie", "Freddie", "Oscar", "Leo", "Archie", "Joshua",
    "James", "William", "Henry", "Liam", "Mason", "Logan", "Ethan", "Aiden", "Jayden", "Tyler", "Brandon", "Caleb",
    "Connor", "Ryan", "Dylan", "Luke", "Owen", "Cameron", "Jordan", "Austin", "Hunter", "Chase", "Blake", "Cole",
    "Kyle", "Bradley", "Callum", "Kieran", "Lewis", "Reece", "Jake", "Max", "Finn", "Riley", "Zach", "Hayden",
    "Mitchell", "Lachlan", "Cooper", "Hamish", "Declan", "Seamus", "Travis", "Wyatt", "Carter", "Parker", "Easton",
    "Brody", "Colton", "Gavin", "Jaxon", "Nolan", "Tanner", "Trent", "Wesley", "Xavier",
  ],
  es: [
    "Alejandro", "Pablo", "Daniel", "Hugo", "Alvaro", "Adrian", "David", "Diego", "Javier", "Mario", "Sergio",
    "Marcos", "Manuel", "Ivan", "Carlos", "Jorge", "Ruben", "Raul", "Miguel", "Iker", "Unai", "Mateo", "Santiago",
    "Sebastian", "Nicolas", "Martin", "Tomas", "Joaquin", "Benjamin", "Agustin", "Facundo", "Lautaro", "Thiago",
    "Emiliano", "Rodrigo", "Gonzalo", "Ignacio", "Felipe", "Cristobal", "Vicente", "Bruno", "Gael", "Leonel",
    "Andres", "Camilo", "Esteban", "Fernando", "Ricardo", "Kevin", "Jhon", "Brayan", "Luis", "Angel", "Emilio",
  ],
  pt: [
    "Gabriel", "Lucas", "Matheus", "Pedro", "Guilherme", "Gustavo", "Rafael", "Felipe", "Bruno", "Joao", "Vinicius",
    "Leonardo", "Eduardo", "Caio", "Davi", "Arthur", "Enzo", "Heitor", "Bernardo", "Thiago", "Murilo", "Otavio",
    "Igor", "Renan", "Diogo", "Rodrigo", "Tiago", "Afonso", "Duarte", "Goncalo", "Rui", "Andre", "Vitor", "Ruan",
    "Kaique", "Kauan", "Wesley", "Wallace", "Yago", "Breno", "Danilo", "Henrique", "Samuel", "Lorenzo", "Raul",
  ],
  de: [
    "Lukas", "Leon", "Finn", "Jonas", "Paul", "Luca", "Felix", "Elias", "Noah", "Ben", "Niklas", "Tim", "Jannik",
    "Moritz", "Maximilian", "Julian", "Tobias", "Fabian", "Florian", "Philipp", "Sebastian", "Marcel", "Dennis",
    "Kevin", "Marvin", "Jan", "Nico", "Lars", "Sven", "Jens", "Kai", "Malte", "Hannes", "Mats", "Till", "Levin",
  ],
  nl: [
    "Daan", "Sem", "Thijs", "Lars", "Bram", "Jesse", "Ruben", "Stijn", "Joris", "Sven", "Niels", "Tijn", "Milan",
    "Luuk", "Jelle", "Wout", "Gijs", "Koen", "Bas", "Floris", "Mees", "Siem", "Jasper", "Arne", "Wannes", "Robbe",
    "Seppe", "Kobe", "Brecht", "Jens", "Pieter", "Jonas",
  ],
  nordic: [
    "Emil", "Oscar", "William", "Lucas", "Viktor", "Elias", "Hugo", "Axel", "Anton", "Isak", "Filip", "Oliver",
    "Magnus", "Mikkel", "Rasmus", "Frederik", "Mathias", "Kasper", "Jonas", "Sander", "Henrik", "Sindre", "Eirik",
    "Torvald", "Leevi", "Eetu", "Aleksi", "Joona", "Onni", "Veeti", "Niko", "Ville", "Linus", "Melvin", "Vilmer",
    "Bjorn", "Leif", "Odin", "Sigurd", "Ragnar", "Gustav",
  ],
  it: [
    "Francesco", "Alessandro", "Lorenzo", "Andrea", "Matteo", "Leonardo", "Gabriele", "Riccardo", "Tommaso",
    "Edoardo", "Federico", "Davide", "Giuseppe", "Marco", "Luca", "Simone", "Pietro", "Filippo", "Giacomo",
    "Nicolo", "Samuele", "Emanuele", "Christian", "Cristian", "Michele", "Daniele", "Stefano", "Enea",
  ],
  east: [
    "Jakub", "Kacper", "Szymon", "Filip", "Mateusz", "Bartosz", "Mikolaj", "Wiktor", "Igor", "Oskar", "Dominik",
    "Bence", "Levente", "Mate", "Daniel", "Adam", "Andrei", "Mihai", "Stefan", "Vlad", "Alexandru", "Dmitri",
    "Artem", "Maksim", "Nikita", "Kirill", "Denis", "Yaroslav", "Bogdan", "Luka", "Marko", "Nikola", "Petr", "Ondrej",
  ],
  ar: [
    "Mohammed", "Ahmed", "Abdullah", "Omar", "Ali", "Khalid", "Faisal", "Fahad", "Saud", "Turki", "Nasser",
    "Sultan", "Rakan", "Nawaf", "Bader", "Majed", "Yousef", "Ibrahim", "Hamza", "Ziyad", "Rayan", "Talal",
    "Hassan", "Hussein", "Mansour", "Saad", "Waleed", "Yazeed", "Meshal", "Anas", "Karim", "Youssef", "Mehdi",
    "Ilyas", "Amine", "Adel", "Tarek", "Hatem", "Raed", "Zaid", "Bilal", "Ayman",
  ],
  jp: [
    "Haruto", "Yuto", "Sota", "Yuki", "Hayato", "Haruki", "Ryusei", "Koki", "Sora", "Riku", "Kaito", "Yamato",
    "Ren", "Takumi", "Daiki", "Kenta", "Shota", "Yuma", "Kazuki", "Ryota", "Takeru", "Hiroto", "Asahi", "Minato",
    "Itsuki", "Kenji", "Akira", "Daichi", "Hikaru", "Sho", "Tsubasa", "Yusuke", "Taiga", "Kosei", "Rui",
  ],
  kr: [
    "Minjun", "Seojun", "Dohyun", "Jiho", "Junwoo", "Hyunwoo", "Jiwoo", "Minho", "Taeyang", "Jaehyun", "Sungmin",
    "Donghyun", "Seungwoo", "Jinwoo", "Yejun", "Woojin", "Hajun", "Junho", "Kyungho", "Sanghyeok",
  ],
  sea: [
    "Aiden", "Ryan", "Jun", "Wei", "Jian", "Hao", "Ming", "Arif", "Hafiz", "Haziq", "Aiman", "Danish", "Irfan",
    "Putra", "Rizky", "Fajar", "Dimas", "Bayu", "Arjun", "Rohan", "Aarav", "Kabir", "Vihaan", "Ishaan", "Kiet",
    "Minh", "Tuan", "Khoa", "Somchai", "Krit", "Nattapong", "Paolo", "Miguel", "Joshua", "Carlo", "Rafael",
  ],
  // Afrique subsaharienne : francophone, Nigeria et Ghana, Est, Sud.
  afrwest: [
    "Moussa", "Mamadou", "Ousmane", "Ibrahima", "Cheikh", "Abdou", "Modou", "Sekou", "Issa", "Amadou", "Boubacar",
    "Lamine", "Idrissa", "Souleymane", "Bakary", "Demba", "Alioune", "Junior", "Patrick", "Christian", "Emmanuel",
    "Didier", "Serge", "Fabrice", "Landry", "Cedric", "Yannick", "Rodrigue", "Herve", "Pape", "Malick", "Salif",
  ],
  afreng: [
    "Kofi", "Kwame", "Yaw", "Kojo", "Kwabena", "Kwesi", "Emeka", "Chidi", "Tunde", "Femi", "Segun", "Obinna", "Yakubu",
    "Chinedu", "Ikenna", "Uche", "Dayo", "Tobi", "Kunle", "Musa", "Emmanuel", "Daniel", "Samuel", "David",
  ],
  afreast: [
    "Kamau", "Otieno", "Juma", "Baraka", "Mwangi", "Barasa", "Hamisi", "Rashidi", "Kiprono", "Brian", "Kevin", "Dennis",
    "Collins", "Omondi", "Kelvin", "Moses", "Salim", "Daudi", "Amani", "Jabari",
  ],
  afrsouth: [
    "Sipho", "Thabo", "Lwazi", "Bongani", "Mandla", "Themba", "Sizwe", "Tumelo", "Lerato", "Tendai", "Farai", "Tatenda",
    "Kagiso", "Tshepo", "Ayanda", "Liam", "Ethan", "Joshua", "Ruan", "Johan", "Pieter", "Dylan", "Keegan", "Ryan",
    "Jaco", "Tristan", "Wian", "Reece",
  ],
};

/**
 * Groupe de prénoms d'une nationalité (codes ISO minuscules, gb-eng etc.). Inconnue : null (tous les groupes).
 * @type {Record<string, NameGroup>}
 */
export const NATIONALITY_GROUP = {
  fr: "fr", be: "fr", ch: "fr", re: "fr", lu: "fr", mc: "fr",
  gb: "en", "gb-eng": "en", "gb-sct": "en", "gb-wls": "en", ie: "en", us: "en", ca: "en", au: "en", nz: "en",
  sn: "afrwest", ml: "afrwest", gn: "afrwest", ci: "afrwest", bf: "afrwest", ne: "afrwest", tg: "afrwest", bj: "afrwest",
  cm: "afrwest", ga: "afrwest", cg: "afrwest", cd: "afrwest", td: "afrwest", cf: "afrwest",
  ng: "afreng", gh: "afreng", sl: "afreng", lr: "afreng", gm: "afreng",
  ke: "afreast", tz: "afreast", ug: "afreast", rw: "afreast", et: "afreast",
  za: "afrsouth", na: "afrsouth", zw: "afrsouth", bw: "afrsouth", zm: "afrsouth", ls: "afrsouth", sz: "afrsouth",
  es: "es", mx: "es", ar: "es", cl: "es", pe: "es", co: "es", uy: "es", py: "es", pr: "es", ve: "es", ec: "es",
  br: "pt", pt: "pt",
  de: "de", at: "de",
  nl: "nl",
  dk: "nordic", se: "nordic", no: "nordic", fi: "nordic", is: "nordic",
  it: "it",
  pl: "east", hu: "east", ro: "east", ru: "east", by: "east", ua: "east", cz: "east", sk: "east", rs: "east", hr: "east",
  sa: "ar", kw: "ar", ae: "ar", ma: "ar", eg: "ar", jo: "ar", dz: "ar", iq: "ar", qa: "ar", bh: "ar", om: "ar", tn: "ar",
  ly: "ar", sd: "ar", mr: "ar",
  jp: "jp",
  kr: "kr",
  sg: "sea", my: "sea", th: "sea", ph: "sea", id: "sea", in: "sea", vn: "sea", hk: "sea", cn: "sea", pk: "sea", mv: "sea",
};
