import type { Catalog, Entry } from "../../../src/ai/contracts";

function entry(id: string, nameAr: string, ...aliases: string[]): Entry {
  return { id, nameAr, aliases };
}

export const catalog: Catalog = {
  customers: [
    entry("menon", "شركة MENON", "مينون", "مينن", "MENON"),
    entry("palace", "قصر الأناقة"),
    entry("house", "بيت الأثاث"),
  ],
  products: [
    entry("shell-3", "ثلاثية قشرة"),
    entry("shell-2", "ثنائية قشرة"),
    entry("shell-leather", "ثلاثية قشرة جلد"),
    entry("sydney-3", "ثلاثية سيدني", "ثلاثية سدني"),
    entry("sydney-2", "ثنائية سيدني", "ثونيه سيدني"),
    entry("sydney-1", "فوتيه سيدني"),
    entry("sydney-set", "انتريه سيدني", "طقم سيدني"),
    entry("tokyo", "كرسي طوكيو"),
    entry("gold-3", "ثلاثية جولدي", "ثلاثية جولد"),
    entry("gold-2", "ثنائية جولدي", "ثنائية جولد"),
    entry("gold-1", "فوتيه جولدي", "كرسي جولد", "فوتي جولد"),
    entry("concord-2", "ثنائية كونكورد"),
    entry("concord-3", "ثلاثية كونكورد"),
    entry("concord-1", "فوتيه كونكورد", "كرسي كونكورد"),
    entry("concord-corner", "ركنة كونكورد"),
    entry("concord-set", "انتريه كونكورد", "طقم كونكورد"),
    entry("miami", "انتريه ميامي", "طقم ميامي"),
    entry("stella-3", "ثلاثية ستيلا"),
    entry("stella-2", "ثنائية ستيلا"),
    entry("stella-1", "فوتيه ستيلا", "كرسي ستيلا"),
    entry("karma", "كرسي كارما"),
    entry("camellia", "كرسي كاميليا", "كاميليا"),
    entry("whitey", "كرسي وايتي", "وايتي"),
    entry("circle", "كرسي سيركل", "سركل"),
    entry("circle-brown", "كرسي سيركل بني فاتح", "سيركل بني فاتح"),
    entry("olivia-brown", "كرسي أوليفيا بني", "اوليفيا بني"),
    entry("galaxy", "كرسي جالكسي", "جالكسي"),
    entry("chair-120", "كرسي 120"),
  ],
};
