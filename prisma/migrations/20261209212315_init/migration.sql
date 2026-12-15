-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Mood" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "valence" REAL NOT NULL DEFAULT 0.2,
    "energy" REAL NOT NULL DEFAULT 0.4,
    "reason" TEXT NOT NULL DEFAULT 'Спокойное утро',
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "MoodHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "valence" REAL NOT NULL,
    "energy" REAL NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "UserFact" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "text" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'general',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "LifeEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "participants" TEXT NOT NULL DEFAULT '',
    "tag" TEXT NOT NULL DEFAULT 'neutral',
    "moodDeltaValence" REAL NOT NULL DEFAULT 0,
    "moodDeltaEnergy" REAL NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "NewsItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "publishedAt" DATETIME NOT NULL,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Adaptation" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "initiative" REAL NOT NULL DEFAULT 0.4,
    "formality" REAL NOT NULL DEFAULT 0,
    "topicWeights" TEXT NOT NULL DEFAULT '{"кино":1,"музыка":1,"работа":1,"отношения":1,"новости":1}',
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AdaptationHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "field" TEXT NOT NULL,
    "oldValue" TEXT NOT NULL,
    "newValue" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "UserFact_text_key" ON "UserFact"("text");

-- CreateIndex
CREATE UNIQUE INDEX "NewsItem_link_key" ON "NewsItem"("link");
