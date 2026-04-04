// Reusable location utilities and city list

export const INDIA_CITIES = [
  // Telangana Major Cities & Districts
  { name: "Hyderabad, Telangana", lat: 17.385, lng: 78.4867 },
  { name: "Warangal, Telangana", lat: 17.9784, lng: 79.5941 },
  { name: "Nizamabad, Telangana", lat: 18.6725, lng: 78.0941 },
  { name: "Khammam, Telangana", lat: 17.2473, lng: 80.1514 },
  { name: "Karimnagar, Telangana", lat: 18.4386, lng: 79.1288 },
  { name: "Ramagundam, Telangana", lat: 18.755, lng: 79.474 },
  { name: "Mahabubnagar, Telangana", lat: 16.7439, lng: 77.9858 },
  { name: "Nalgonda, Telangana", lat: 17.0577, lng: 79.2684 },
  { name: "Adilabad, Telangana", lat: 19.6641, lng: 78.532 },
  { name: "Suryapet, Telangana", lat: 17.1405, lng: 79.6236 },
  { name: "Miryalaguda, Telangana", lat: 16.8722, lng: 79.5625 },
  { name: "Jagtial, Telangana", lat: 18.7947, lng: 78.9161 },
  { name: "Mancherial, Telangana", lat: 18.8714, lng: 79.4428 },
  { name: "Bellampalli, Telangana", lat: 19.0558, lng: 79.4931 },
  { name: "Kothagudem, Telangana", lat: 17.5554, lng: 80.6184 },
  { name: "Palwancha, Telangana", lat: 17.6, lng: 80.6833 },
  { name: "Secunderabad, Telangana", lat: 17.4399, lng: 78.4983 },
  { name: "Medak, Telangana", lat: 18.0466, lng: 78.2608 },
  { name: "Siddipet, Telangana", lat: 18.1019, lng: 78.8521 },
  { name: "Wanaparthy, Telangana", lat: 16.3667, lng: 78.0667 },

  // Andhra Pradesh Major Cities & Districts
  { name: "Visakhapatnam, Andhra Pradesh", lat: 17.6868, lng: 83.2185 },
  { name: "Vijayawada, Andhra Pradesh", lat: 16.5062, lng: 80.648 },
  { name: "Guntur, Andhra Pradesh", lat: 16.3067, lng: 80.4365 },
  { name: "Nellore, Andhra Pradesh", lat: 14.4426, lng: 79.9865 },
  { name: "Kurnool, Andhra Pradesh", lat: 15.8281, lng: 78.0373 },
  { name: "Rajahmundry, Andhra Pradesh", lat: 17.0005, lng: 81.804 },
  { name: "Tirupati, Andhra Pradesh", lat: 13.6288, lng: 79.4192 },
  { name: "Kakinada, Andhra Pradesh", lat: 16.9891, lng: 82.2475 },
  { name: "Anantapur, Andhra Pradesh", lat: 14.6819, lng: 77.6006 },
  { name: "Kadapa, Andhra Pradesh", lat: 14.4673, lng: 78.8242 },
  { name: "Eluru, Andhra Pradesh", lat: 16.7107, lng: 81.0952 },
  { name: "Ongole, Andhra Pradesh", lat: 15.5057, lng: 79.5625 },
  { name: "Chittoor, Andhra Pradesh", lat: 13.2172, lng: 79.1003 },
  { name: "Machilipatnam, Andhra Pradesh", lat: 16.1905, lng: 81.1362 },
  { name: "Tenali, Andhra Pradesh", lat: 16.242, lng: 80.64 },
  { name: "Proddatur, Andhra Pradesh", lat: 14.7502, lng: 78.5481 },
  { name: "Hindupur, Andhra Pradesh", lat: 13.8292, lng: 77.4914 },
  { name: "Bhimavaram, Andhra Pradesh", lat: 16.5408, lng: 81.5212 },
  { name: "Madanapalle, Andhra Pradesh", lat: 13.5503, lng: 78.5029 },
  { name: "Guntakal, Andhra Pradesh", lat: 15.1711, lng: 77.3737 },
  { name: "Dharmavaram, Andhra Pradesh", lat: 14.4142, lng: 77.7204 },
  { name: "Gudivada, Andhra Pradesh", lat: 16.4317, lng: 80.9926 },
  { name: "Srikakulam, Andhra Pradesh", lat: 18.2969, lng: 83.8968 },
  { name: "Vizianagaram, Andhra Pradesh", lat: 18.1067, lng: 83.3956 },
  { name: "Amalapuram, Andhra Pradesh", lat: 16.5787, lng: 82.0061 },
  { name: "Tadepalligudem, Andhra Pradesh", lat: 16.8138, lng: 81.5212 },
  { name: "Chirala, Andhra Pradesh", lat: 15.8238, lng: 80.3521 },
  { name: "Nandyal, Andhra Pradesh", lat: 15.4786, lng: 78.4836 },
  { name: "Adoni, Andhra Pradesh", lat: 15.6322, lng: 77.2749 },
  { name: "Markapur, Andhra Pradesh", lat: 15.735, lng: 79.2706 },

  // Karnataka Major Cities & Districts
  { name: "Bangalore, Karnataka", lat: 12.9716, lng: 77.5946 },
  { name: "Mysore, Karnataka", lat: 12.2958, lng: 76.6394 },
  { name: "Belagavi, Karnataka", lat: 15.8637, lng: 74.5037 },
  { name: "Hubballi, Karnataka", lat: 15.3647, lng: 75.1337 },
  { name: "Dharwad, Karnataka", lat: 15.4589, lng: 75.0779 },
  { name: "Tumkur, Karnataka", lat: 13.2167, lng: 77.1144 },
  { name: "Davangere, Karnataka", lat: 14.4667, lng: 75.9167 },
  { name: "Gulbarga, Karnataka", lat: 17.3245, lng: 76.8343 },
  { name: "Raichur, Karnataka", lat: 16.2133, lng: 77.3563 },
  { name: "Bidar, Karnataka", lat: 17.9143, lng: 77.5289 },
  { name: "Hassan, Karnataka", lat: 13.2013, lng: 75.6755 },
  { name: "Chitradurga, Karnataka", lat: 14.2268, lng: 75.8505 },
  { name: "Chikmagalur, Karnataka", lat: 13.3173, lng: 75.7139 },
  { name: "Kolar, Karnataka", lat: 13.1384, lng: 78.1342 },
  { name: "Mangalore, Karnataka", lat: 12.8628, lng: 74.8545 },
  { name: "Udupi, Karnataka", lat: 13.3385, lng: 74.7421 },

  // Maharashtra Major Cities & Districts
  { name: "Mumbai, Maharashtra", lat: 19.0760, lng: 72.8777 },
  { name: "Pune, Maharashtra", lat: 18.5204, lng: 73.8567 },
  { name: "Nagpur, Maharashtra", lat: 21.1458, lng: 79.0882 },
  { name: "Nashik, Maharashtra", lat: 19.9975, lng: 73.7898 },
  { name: "Aurangabad, Maharashtra", lat: 19.8762, lng: 75.3433 },
  { name: "Solapur, Maharashtra", lat: 17.6599, lng: 75.9064 },
  { name: "Kolhapur, Maharashtra", lat: 16.6955, lng: 73.7329 },
  { name: "Sangli, Maharashtra", lat: 16.8633, lng: 74.5567 },
  { name: "Miraj, Maharashtra", lat: 16.8167, lng: 74.7667 },
  { name: "Satara, Maharashtra", lat: 17.6558, lng: 73.9908 },
  { name: "Karad, Maharashtra", lat: 17.2992, lng: 73.8 },
  { name: "Bijapur, Maharashtra", lat: 16.8303, lng: 75.7314 },
  { name: "Akola, Maharashtra", lat: 20.7156, lng: 76.9878 },
  { name: "Amravati, Maharashtra", lat: 21.5643, lng: 78.7615 },
  { name: "Buldhana, Maharashtra", lat: 20.5069, lng: 76.1829 },
  { name: "Yavatmal, Maharashtra", lat: 20.3889, lng: 78.1301 },
  { name: "Latur, Maharashtra", lat: 18.4088, lng: 76.2361 },
  { name: "Parbhani, Maharashtra", lat: 19.2683, lng: 76.7697 },
  { name: "Jalna, Maharashtra", lat: 19.8385, lng: 75.8845 },

  // Gujarat Major Cities & Districts
  { name: "Ahmedabad, Gujarat", lat: 23.0225, lng: 72.5714 },
  { name: "Surat, Gujarat", lat: 21.1703, lng: 72.8311 },
  { name: "Vadodara, Gujarat", lat: 22.3072, lng: 73.1812 },
  { name: "Rajkot, Gujarat", lat: 22.3039, lng: 70.8022 },
  { name: "Bhavnagar, Gujarat", lat: 21.7645, lng: 71.9520 },
  { name: "Jamnagar, Gujarat", lat: 22.4707, lng: 70.0883 },
  { name: "Junagadh, Gujarat", lat: 21.5154, lng: 70.4624 },
  { name: "Gandhinagar, Gujarat", lat: 23.1815, lng: 72.6298 },
  { name: "Anand, Gujarat", lat: 22.5645, lng: 72.9289 },
  { name: "Mehsana, Gujarat", lat: 23.5840, lng: 72.4431 },
  { name: "Patan, Gujarat", lat: 23.8686, lng: 72.1233 },
  { name: "Visnagar, Gujarat", lat: 23.7286, lng: 72.3833 },
  { name: "Godhra, Gujarat", lat: 22.7726, lng: 73.6087 },
  { name: "Porbandar, Gujarat", lat: 21.6412, lng: 69.6118 },
  { name: "Dwarka, Gujarat", lat: 22.2505, lng: 68.9678 },
  { name: "Una, Gujarat", lat: 23.5119, lng: 71.9158 },
  { name: "Sidhpur, Gujarat", lat: 23.6667, lng: 72.2833 },
  { name: "Palanpur, Gujarat", lat: 23.8883, lng: 72.4328 },
  { name: "Nadiad, Gujarat", lat: 22.6424, lng: 72.8679 },
];

// Extract state from city name
export function getStateFromCity(cityName: string): string {
  return cityName.split(", ")[1] || "";
}

// Get all unique states
export function getAllStates(): string[] {
  const states = new Set<string>();
  INDIA_CITIES.forEach((c) => {
    const state = getStateFromCity(c.name);
    if (state) states.add(state);
  });
  return Array.from(states).sort();
}

// Get cities for a specific state
export function getCitiesByState(state: string) {
  return INDIA_CITIES.filter((c) => getStateFromCity(c.name) === state);
}

// simple nearest-city helper
export function findClosestCity(lat: number, lng: number) {
  let closest = INDIA_CITIES[0];
  let minDist = Infinity;
  for (const c of INDIA_CITIES) {
    const d = Math.hypot(c.lat - lat, c.lng - lng);
    if (d < minDist) {
      minDist = d;
      closest = c;
    }
  }
  return closest.name;
}

// haversine distance in kilometers
export function haversineDistance(
  a: [number, number],
  b: [number, number],
) {
  const [lat1, lon1] = a.map((v) => (v * Math.PI) / 180);
  const [lat2, lon2] = b.map((v) => (v * Math.PI) / 180);
  const dlat = lat2 - lat1;
  const dlon = lon2 - lon1;
  const R = 6371; // km
  const h =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dlon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
