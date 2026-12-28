export {
  type AnnotationListFilter,
  type AnnotationsRepository,
  type AnnotationUpdatePatch,
  type BacklinksFilter,
  type ChapterUpdatePatch,
  createAnnotationsRepository,
} from './repository';
export { createAnnotationsRoutes } from './routes';
export { annotations, userCourseChapters } from './schema';
export {
  type AnnotationsService,
  type CreateAnnotationsServiceDeps,
  createAnnotationsService,
} from './service';
