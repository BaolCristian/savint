-- CreateTable
CREATE TABLE "PlayerPresence" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "playerName" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "totalMs" INTEGER NOT NULL,

    CONSTRAINT "PlayerPresence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlayerPresence_sessionId_questionId_playerName_key" ON "PlayerPresence"("sessionId", "questionId", "playerName");

-- AddForeignKey
ALTER TABLE "PlayerPresence" ADD CONSTRAINT "PlayerPresence_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerPresence" ADD CONSTRAINT "PlayerPresence_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;
