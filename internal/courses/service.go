package courses

import (
	"context"
	languagev1 "qrim/gen/go/language/v1"
	"qrim/gen/go/language/v1/languagev1connect"

	"connectrpc.com/connect"
)

type CourseServer struct {
	languagev1connect.UnimplementedCourseServiceHandler
}

func (s *CourseServer) ListCourses(
	ctx context.Context,
	req *connect.Request[languagev1.ListCoursesRequest],
) (*connect.Response[languagev1.ListCoursesResponse], error) {

	return connect.NewResponse(
		&languagev1.ListCoursesResponse{},
	), nil
}
