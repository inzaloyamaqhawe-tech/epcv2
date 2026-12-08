// Public synthetic examples only. Actual site data belongs in the private workspace.
export const beamSites = [
  {
    "id": "example-solar-1",
    "propertyId": "EXAMPLE-01",
    "name": "Example Site 01 – Commercial",
    "location": "South African example portfolio",
    "province": "Western Cape",
    "manufacturer": "Example PV system",
    "capacityKwp": 400,
    "snapshot": {
      "at": "2026-12-08 10:00",
      "solarW": 280000,
      "gridW": 110,
      "loadW": 350000
    },
    "source": "Illustrative example dataset",
    "notes": [
      "Synthetic example figures for exploring the property workflow."
    ],
    "periodStart": "2026-09-01",
    "periodEnd": "2026-11-19",
    "days": 80,
    "generation": 140000,
    "solarUsed": 139000,
    "gridImport": 300000,
    "gridExport": 1000,
    "consumption": 439000,
    "flowConsumption": 439000,
    "selfConsumptionPercent": 99.3,
    "selfSufficiencyPercent": 31.7
  },
  {
    "id": "example-solar-2",
    "propertyId": "EXAMPLE-02",
    "name": "Example Site 02 – Hybrid",
    "location": "South African example portfolio",
    "province": "KwaZulu-Natal",
    "manufacturer": "Example hybrid system",
    "capacityKwp": null,
    "snapshot": {
      "at": "2026-12-08 10:00",
      "solarW": 2200,
      "gridW": 120,
      "loadW": 3200
    },
    "source": "Illustrative example dataset",
    "notes": [
      "Synthetic example figures for exploring the property workflow."
    ],
    "periodStart": "2026-09-01",
    "periodEnd": "2026-11-19",
    "days": 80,
    "generation": 2000,
    "solarUsed": 1800,
    "gridImport": 7000,
    "gridExport": 200,
    "consumption": 8500,
    "flowConsumption": 8500,
    "selfConsumptionPercent": 90,
    "selfSufficiencyPercent": 17.6,
    "battery": {
      "charged": 600,
      "discharged": 300,
      "solarCharged": 500,
      "gridCharged": 100,
      "storedOrLosses": 300,
      "directSolar": 1200
    }
  },
  {
    "id": "example-solar-3",
    "propertyId": "EXAMPLE-03",
    "name": "Example Site 03 – Industrial",
    "location": "South African example portfolio",
    "province": "Gauteng",
    "manufacturer": "Example hybrid system",
    "capacityKwp": 420,
    "snapshot": {
      "at": "2026-12-08 10:00",
      "solarW": 2300,
      "gridW": 130,
      "loadW": 3300
    },
    "source": "Illustrative example dataset",
    "notes": [
      "Synthetic example figures for exploring the property workflow."
    ]
  },
  {
    "id": "example-solar-4",
    "propertyId": "EXAMPLE-04",
    "name": "Example Site 04 – Retail",
    "location": "South African example portfolio",
    "province": "Western Cape",
    "manufacturer": "Example PV system",
    "capacityKwp": 450,
    "snapshot": {
      "at": "2026-12-08 10:00",
      "solarW": 320000,
      "gridW": 140,
      "loadW": 370000
    },
    "source": "Illustrative example dataset",
    "notes": [
      "Synthetic example figures for exploring the property workflow."
    ]
  },
  {
    "id": "example-solar-5",
    "propertyId": "EXAMPLE-05",
    "name": "Example Site 05 – Community",
    "location": "South African example portfolio",
    "province": "Western Cape",
    "manufacturer": "Example hybrid system",
    "capacityKwp": 40,
    "snapshot": {
      "at": "2026-12-08 10:00",
      "solarW": 2500,
      "gridW": 150,
      "loadW": 3500,
      "batteryW": 500,
      "batteryState": "Charging",
      "chargePercent": 75
    },
    "source": "Illustrative example dataset",
    "notes": [
      "Synthetic example figures for exploring the property workflow."
    ],
    "batteryCapacityKwh": null
  },
  {
    "id": "example-solar-6",
    "propertyId": "EXAMPLE-06",
    "name": "Example Site 06 – Residential",
    "location": "South African example portfolio",
    "province": "Free State",
    "manufacturer": "Example hybrid system",
    "capacityKwp": 5,
    "snapshot": {
      "at": "2026-12-08 10:00",
      "solarW": 2600,
      "gridW": 160,
      "loadW": 3600,
      "batteryW": 500,
      "batteryState": "Charging",
      "chargePercent": 75
    },
    "source": "Illustrative example dataset",
    "notes": [
      "Synthetic example figures for exploring the property workflow."
    ],
    "batteryCapacityKwh": 10
  },
  {
    "id": "example-solar-7",
    "propertyId": "EXAMPLE-07",
    "name": "Example Site 07 – Residential",
    "location": "South African example portfolio",
    "province": "Free State",
    "manufacturer": "Example hybrid system",
    "capacityKwp": 5,
    "snapshot": {
      "at": "2026-12-08 10:00",
      "solarW": 2700,
      "gridW": 170,
      "loadW": 3700,
      "batteryW": 500,
      "batteryState": "Charging",
      "chargePercent": 75
    },
    "source": "Illustrative example dataset",
    "notes": [
      "Synthetic example figures for exploring the property workflow."
    ],
    "batteryCapacityKwh": 10
  },
  {
    "id": "example-solar-8",
    "propertyId": "EXAMPLE-08",
    "name": "Example Site 08 – Residential",
    "location": "South African example portfolio",
    "province": "Mpumalanga",
    "manufacturer": "Example hybrid system",
    "capacityKwp": 4.5,
    "snapshot": {
      "at": "2026-12-08 10:00",
      "solarW": 2800,
      "gridW": 180,
      "loadW": 3800,
      "batteryW": 500,
      "batteryState": "Charging",
      "chargePercent": 75
    },
    "source": "Illustrative example dataset",
    "notes": [
      "Synthetic example figures for exploring the property workflow."
    ],
    "batteryCapacityKwh": 10
  }
];
