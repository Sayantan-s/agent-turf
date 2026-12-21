"""Built-in agent templates the playground starts from."""

from fastapi import APIRouter, HTTPException, status

from app.agents.definition import BUILTIN_VARIABLES
from app.agents.templates import get_templates
from app.schemas.agents import TemplateDetailResponse, TemplateListResponse, TemplateSummary

router = APIRouter(prefix="/api/v1/templates", tags=["templates"])


@router.get("", response_model=TemplateListResponse, summary="List agent templates")
async def list_templates() -> TemplateListResponse:
    """Templates in picker order, plus the built-in template variables."""
    return TemplateListResponse(
        templates=[
            TemplateSummary(
                id=template.slug,
                source="builtin",
                title=template.title,
                name=template.definition.name,
                description=template.definition.description,
                language=template.definition.language,
                gender=template.definition.gender,
            )
            for template in get_templates().values()
        ],
        builtins=BUILTIN_VARIABLES,
    )


@router.get(
    "/{template_id}", response_model=TemplateDetailResponse, summary="Get an agent template"
)
async def get_template(template_id: str) -> TemplateDetailResponse:
    """A template's full definition and its greeting for each gender."""
    template = get_templates().get(template_id)
    if template is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown template")
    return TemplateDetailResponse(
        id=template.slug,
        source="builtin",
        title=template.title,
        definition=template.definition,
        greetings=template.greetings,
    )
