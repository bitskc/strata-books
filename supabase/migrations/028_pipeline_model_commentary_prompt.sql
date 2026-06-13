-- Add LLM model selection and editable commentary prompt to pipeline jobs
ALTER TABLE pipeline_jobs ADD COLUMN IF NOT EXISTS llm_model varchar(100);
ALTER TABLE pipeline_jobs ADD COLUMN IF NOT EXISTS commentary_prompt text;
