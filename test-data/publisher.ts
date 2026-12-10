const publisherLocations = [
  { address: "Office No. 214, Sector 18, Noida", pincode: "201301", state: /Uttar Pradesh/i, district: /Gautam Buddha Nagar|GB Nagar/i, city: /Noida|Gautam Buddha Nagar/i },
  { address: "Office No. 326, Sector 62, Noida", pincode: "201309", state: /Uttar Pradesh/i, district: /Gautam Buddha Nagar|GB Nagar/i, city: /Noida|Gautam Buddha Nagar/i },
  { address: "Office No. 418, Sector 63, Noida", pincode: "201307", state: /Uttar Pradesh/i, district: /Gautam Buddha Nagar|GB Nagar/i, city: /Noida|Gautam Buddha Nagar/i },
  { address: "Office No. 512, Sector 15, Noida", pincode: "201301", state: /Uttar Pradesh/i, district: /Gautam Buddha Nagar|GB Nagar/i, city: /Noida|Gautam Buddha Nagar/i },
  { address: "Office No. 607, Sector 16, Noida", pincode: "201301", state: /Uttar Pradesh/i, district: /Gautam Buddha Nagar|GB Nagar/i, city: /Noida|Gautam Buddha Nagar/i },
  { address: "Office No. 721, Sector 44, Noida", pincode: "201303", state: /Uttar Pradesh/i, district: /Gautam Buddha Nagar|GB Nagar/i, city: /Noida|Gautam Buddha Nagar/i },
] as const;

const selectedLocation = publisherLocations[Math.floor(Math.random() * publisherLocations.length)];

export const publisher = {
  nameInEnglish: "Rajendra Verma",
  ...selectedLocation,
  email: `rajendra.verma.${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}@yopmail.com`,
  mobile: `7${Math.floor(100000000 + Math.random() * 900000000)}`,
};
