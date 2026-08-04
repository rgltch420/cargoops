-- CreateEnum
CREATE TYPE "ShipmentMode" AS ENUM ('SEA', 'AIR', 'ROAD', 'COURIER', 'MULTIMODAL');

-- CreateEnum
CREATE TYPE "ShipmentDirection" AS ENUM ('IMPORT', 'EXPORT', 'CROSS_TRADE', 'DOMESTIC');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('DRAFT', 'PENDING_BOOKING', 'BOOKED', 'ORIGIN_HANDLING', 'IN_TRANSIT', 'ARRIVED', 'CUSTOMS_CLEARANCE', 'RELEASED', 'DELIVERED', 'ON_HOLD', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ShipmentEventType" AS ENUM ('CREATED', 'STATUS_CHANGED', 'MILESTONE', 'TRACKING_UPDATE', 'NOTE', 'EXCEPTION', 'DOCUMENT', 'SYNC');

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "reference" VARCHAR(50) NOT NULL,
    "customerReference" VARCHAR(100),
    "bitrixDealId" INTEGER,
    "direction" "ShipmentDirection" NOT NULL,
    "mode" "ShipmentMode" NOT NULL,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'DRAFT',
    "origin" VARCHAR(160) NOT NULL,
    "destination" VARCHAR(160) NOT NULL,
    "cargoDescription" TEXT,
    "packageCount" INTEGER,
    "grossWeightKg" DOUBLE PRECISION,
    "volumeCbm" DOUBLE PRECISION,
    "bookingReference" VARCHAR(100),
    "masterReference" VARCHAR(100),
    "houseReference" VARCHAR(100),
    "carrier" VARCHAR(120),
    "etd" TIMESTAMPTZ(6),
    "atd" TIMESTAMPTZ(6),
    "eta" TIMESTAMPTZ(6),
    "ata" TIMESTAMPTZ(6),
    "latestEventAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_events" (
    "id" BIGSERIAL NOT NULL,
    "shipmentId" UUID NOT NULL,
    "type" "ShipmentEventType" NOT NULL,
    "status" "ShipmentStatus",
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "source" VARCHAR(100) NOT NULL,
    "externalEventId" VARCHAR(160),
    "eventAt" TIMESTAMPTZ(6) NOT NULL,
    "receivedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "correlationId" UUID,
    "actorUserId" UUID,
    "metadata" JSONB,

    CONSTRAINT "shipment_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shipments_reference_key" ON "shipments"("reference");

-- CreateIndex
CREATE INDEX "shipments_status_idx" ON "shipments"("status");

-- CreateIndex
CREATE INDEX "shipments_mode_direction_idx" ON "shipments"("mode", "direction");

-- CreateIndex
CREATE INDEX "shipments_bitrixDealId_idx" ON "shipments"("bitrixDealId");

-- CreateIndex
CREATE INDEX "shipments_eta_idx" ON "shipments"("eta");

-- CreateIndex
CREATE INDEX "shipments_latestEventAt_idx" ON "shipments"("latestEventAt");

-- CreateIndex
CREATE INDEX "shipment_events_shipmentId_eventAt_idx" ON "shipment_events"("shipmentId", "eventAt");

-- CreateIndex
CREATE INDEX "shipment_events_type_idx" ON "shipment_events"("type");

-- CreateIndex
CREATE INDEX "shipment_events_correlationId_idx" ON "shipment_events"("correlationId");

-- CreateIndex
CREATE INDEX "shipment_events_actorUserId_idx" ON "shipment_events"("actorUserId");

-- CreateIndex
CREATE UNIQUE INDEX "shipment_events_source_externalEventId_key" ON "shipment_events"("source", "externalEventId");

-- AddForeignKey
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
