-- AlterTable
ALTER TABLE "agencias" ADD COLUMN     "demonstracaoExpiraEm" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "agencias_demonstracaoExpiraEm_idx" ON "agencias"("demonstracaoExpiraEm");
