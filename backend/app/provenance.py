from datetime import datetime, timezone
from pydantic import BaseModel, Field, model_validator

class SourceRecord(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    # Only example data may lack a link; it must never borrow an official one.
    url: str | None = Field(default=None, min_length=1, max_length=1000)
    # None means this response is catalogue-backed, not a live provider retrieval.
    retrieved_at: datetime | None = Field(default_factory=lambda: datetime.now(timezone.utc))
    freshness_note: str | None = Field(default=None, max_length=300)
    freshness_status: str | None = Field(default=None, max_length=30)

    @model_validator(mode="after")
    def _real_sources_have_a_link(self):
        if self.url is None and self.freshness_status != "demo":
            raise ValueError("a source needs a url unless it is example data")
        return self

class ToolResult(BaseModel):
    ok: bool
    data: dict = Field(default_factory=dict)
    source: SourceRecord | None = None
    error_code: str | None = None
    retryable: bool = False
