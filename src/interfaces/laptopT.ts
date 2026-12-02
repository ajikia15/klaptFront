export type Description = {
  en?: string;
  ka?: string;
  ru?: string;
};

export type LaptopT = {
  id: number;
  title: string;
  price: number;
  brand: string;
  model: string;
  shortDesc: string;
  gpuBrand: string;
  gpuModel: string;
  graphicsType: "Integrated" | "Dedicated";
  vram: string;
  backlightType: string;
  processorBrand: "Intel" | "AMD" | "Apple";
  processorModel: string;
  cores: number;
  threads: number;
  ram: string;
  ramType: "DDR3" | "DDR4" | "DDR5";
  storageType: "HDD" | "SSD" | "HDD + SSD";
  storageCapacity: string;
  screenSize: string;
  screenResolution: string;
  refreshRate: string;
  weight?: string;
  year: number;
  description: Description;
  images: string[];
  tag?: string[];
  stockStatus: "reserved" | "sold" | "in stock";
  userId: number;
  condition: "new" | "like-new" | "used" | "damaged";
  isCertified: boolean;
  competitorPrice?: number | null; // what another Georgian shop charges for the same laptop
  competitorShop?: string; // which shop, e.g. "Zoommer"
  onlyInGeorgia?: boolean; // not sold anywhere else in Georgia
  testResults?: string; // what we found when we tested it, one finding per line
};
