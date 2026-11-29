// Sample kirana catalogue. Prices are illustrative, not live market prices.
// sellBy: "kg" = loose item priced per kilo, "unit" = packaged item priced per piece.
// group: products that a customer may name generically ("surf", "doodh", "dal").
// size: grams or millilitres, used to pick a variant ("500 gram wala surf").

const PRODUCTS = [
  { id: 'atta', name: 'Atta (loose)', sellBy: 'kg', price: 45,
    aliases: ['aata', 'atta', 'aatta', 'gehu ka aata', 'gehun ka atta', 'flour', 'wheat flour', 'आटा', 'गेहूं का आटा'] },
  { id: 'rice', name: 'Rice (Sona Masoori)', sellBy: 'kg', price: 60,
    aliases: ['chawal', 'chaawal', 'rice', 'चावल', 'राइस'] },
  { id: 'sugar', name: 'Sugar', sellBy: 'kg', price: 46,
    aliases: ['cheeni', 'chini', 'shakkar', 'sugar', 'चीनी', 'शक्कर', 'शुगर'] },
  { id: 'toor-dal', name: 'Toor Dal', sellBy: 'kg', price: 160, group: 'dal',
    aliases: ['toor dal', 'tur dal', 'tuvar dal', 'arhar dal', 'arhar', 'toor', 'तूर दाल', 'अरहर दाल', 'अरहर'] },
  { id: 'moong-dal', name: 'Moong Dal', sellBy: 'kg', price: 130, group: 'dal',
    aliases: ['moong dal', 'mung dal', 'moong', 'मूंग दाल', 'मूंग'] },
  { id: 'onion', name: 'Onion', sellBy: 'kg', price: 40,
    aliases: ['pyaaz', 'pyaz', 'pyaj', 'kanda', 'onion', 'onions', 'प्याज', 'कांदा'] },
  { id: 'potato', name: 'Potato', sellBy: 'kg', price: 30,
    aliases: ['aloo', 'alu', 'aalu', 'batata', 'potato', 'potatoes', 'आलू', 'बटाटा'] },
  { id: 'tomato', name: 'Tomato', sellBy: 'kg', price: 40,
    aliases: ['tamatar', 'tomato', 'tomatoes', 'टमाटर'] },
  { id: 'taaza-500', name: 'Amul Taaza Milk 500 ml', sellBy: 'unit', price: 27, group: 'milk', size: 500,
    aliases: ['amul taaza', 'taaza', 'taza', 'amul taza', 'अमूल ताजा', 'ताजा'] },
  { id: 'gold-500', name: 'Amul Gold Milk 500 ml', sellBy: 'unit', price: 34, group: 'milk', size: 500,
    aliases: ['amul gold', 'gold', 'अमूल गोल्ड', 'गोल्ड'] },
  { id: 'surf-500', name: 'Surf Excel 500 g', sellBy: 'unit', price: 70, group: 'surf', size: 500,
    aliases: [] },
  { id: 'surf-1000', name: 'Surf Excel 1 kg', sellBy: 'unit', price: 135, group: 'surf', size: 1000,
    aliases: [] },
  { id: 'salt', name: 'Tata Salt 1 kg', sellBy: 'unit', price: 28,
    aliases: ['namak', 'salt', 'tata salt', 'tata namak', 'नमक', 'टाटा नमक'] },
  { id: 'parle-g', name: 'Parle-G Biscuit', sellBy: 'unit', price: 10,
    aliases: ['parle g', 'parle', 'parleg', 'biscuit', 'biskut', 'पारले जी', 'पारले', 'बिस्किट'] },
  { id: 'maggi', name: 'Maggi Noodles', sellBy: 'unit', price: 14,
    aliases: ['maggi', 'maggie', 'noodles', 'मैगी', 'मेगी'] },
  { id: 'oil', name: 'Fortune Sunflower Oil 1 L', sellBy: 'unit', price: 155,
    aliases: ['tel', 'oil', 'fortune', 'fortune oil', 'refined', 'तेल', 'फॉर्च्यून'] },
  { id: 'eggs', name: 'Eggs', sellBy: 'unit', price: 7,
    aliases: ['anda', 'ande', 'egg', 'eggs', 'अंडा', 'अंडे'] },
  { id: 'bread', name: 'Bread', sellBy: 'unit', price: 45,
    aliases: ['bread', 'double roti', 'ब्रेड', 'डबल रोटी'] },
  { id: 'butter', name: 'Amul Butter 100 g', sellBy: 'unit', price: 58,
    aliases: ['butter', 'makhan', 'makkhan', 'amul butter', 'मक्खन', 'बटर'] },
  { id: 'tea', name: 'Tata Tea Premium 250 g', sellBy: 'unit', price: 130,
    aliases: ['chai patti', 'chai pati', 'chaipatti', 'tea', 'tata tea', 'patti', 'चाय पत्ती', 'चायपत्ती', 'टाटा टी'] },
  { id: 'toothpaste', name: 'Colgate 100 g', sellBy: 'unit', price: 55,
    aliases: ['colgate', 'toothpaste', 'manjan', 'कोलगेट', 'टूथपेस्ट', 'मंजन'] },
  { id: 'soap', name: 'Lifebuoy Soap', sellBy: 'unit', price: 38,
    aliases: ['sabun', 'saabun', 'soap', 'lifebuoy', 'साबुन', 'लाइफबॉय'] },
  { id: 'coke', name: 'Coca-Cola 750 ml', sellBy: 'unit', price: 40,
    aliases: ['coke', 'coca cola', 'cola', 'cold drink', 'thanda', 'कोक', 'कोका कोला', 'कोल्ड ड्रिंक', 'ठंडा'] },
];

// Generic names that point at a group, not one product.
const GROUPS = {
  dal: { name: 'Dal', aliases: ['dal', 'daal', 'दाल'] },
  milk: { name: 'Milk', aliases: ['doodh', 'dudh', 'milk', 'amul doodh', 'amul', 'दूध', 'अमूल'] },
  surf: { name: 'Surf Excel', aliases: ['surf', 'surf excel', 'surf exel', 'sarf', 'washing powder', 'सर्फ', 'सर्फ एक्सेल'] },
};

const byId = new Map(PRODUCTS.map((p) => [p.id, p]));

function getProduct(id) {
  return byId.get(id) || null;
}

function groupMembers(groupId) {
  return PRODUCTS.filter((p) => p.group === groupId);
}

module.exports = { PRODUCTS, GROUPS, getProduct, groupMembers };
