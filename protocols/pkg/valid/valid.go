package valid

import (
	"fmt"
	"reflect"
	"strings"

	"github.com/go-playground/validator/v10"
)

var validate *validator.Validate

func init() {
	validate = validator.New()

	// Регистрируем русские названия полей из тега `label`
	validate.RegisterTagNameFunc(func(fld reflect.StructField) string {
		label := fld.Tag.Get("label")
		if label != "" {
			return label
		}
		return fld.Name
	})

	// Кастомные валидаторы
	_ = validate.RegisterValidation("uuid", validateUUID)
	_ = validate.RegisterValidation("phone", validatePhone)
	_ = validate.RegisterValidation("date", validateDate)
}

func validateUUID(fl validator.FieldLevel) bool {
	val := fl.Field().String()
	if val == "" {
		return true // empty проверяется через required
	}
	// простой формат 8-4-4-4-12
	if len(val) != 36 {
		return false
	}
	for i, c := range val {
		if i == 8 || i == 13 || i == 18 || i == 23 {
			if c != '-' {
				return false
			}
		} else {
			if !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')) {
				return false
			}
		}
	}
	return true
}

func validatePhone(fl validator.FieldLevel) bool {
	val := strings.TrimSpace(fl.Field().String())
	if val == "" {
		return true
	}
	// +7XXXXXXXXXX или 8XXXXXXXXXX
	if len(val) < 10 || len(val) > 16 {
		return false
	}
	for _, c := range val {
		if !((c >= '0' && c <= '9') || c == '+' || c == '-' || c == ' ' || c == '(' || c == ')') {
			return false
		}
	}
	return true
}

func validateDate(fl validator.FieldLevel) bool {
	val := fl.Field().String()
	if val == "" {
		return true
	}
	// YYYY-MM-DD
	if len(val) != 10 {
		return false
	}
	return val[4] == '-' && val[7] == '-'
}

// ValidateStruct валидирует структуру и возвращает читаемую ошибку.
func ValidateStruct(s interface{}) error {
	if err := validate.Struct(s); err != nil {
		if errs, ok := err.(validator.ValidationErrors); ok {
			var msgs []string
			for _, e := range errs {
				msgs = append(msgs, formatError(e))
			}
			return fmt.Errorf("ошибка валидации: %s", strings.Join(msgs, "; "))
		}
		return fmt.Errorf("ошибка валидации: %w", err)
	}
	return nil
}

// ValidateStructList валидирует слайс структур (например, результаты).
func ValidateStructList(list interface{}) error {
	rv := reflect.ValueOf(list)
	if rv.Kind() != reflect.Slice {
		return fmt.Errorf("ожидается слайс")
	}
	var msgs []string
	for i := 0; i < rv.Len(); i++ {
		if err := ValidateStruct(rv.Index(i).Interface()); err != nil {
			msgs = append(msgs, fmt.Sprintf("[%d] %s", i, err.Error()))
		}
	}
	if len(msgs) > 0 {
		return fmt.Errorf("ошибки валидации: %s", strings.Join(msgs, "; "))
	}
	return nil
}

func formatError(e validator.FieldError) string {
	field := e.Field()
	switch e.Tag() {
	case "required":
		return fmt.Sprintf("%s — обязательное поле", field)
	case "email":
		return fmt.Sprintf("%s — некорректный email", field)
	case "min":
		return fmt.Sprintf("%s — минимум %s", field, e.Param())
	case "max":
		return fmt.Sprintf("%s — максимум %s", field, e.Param())
	case "len":
		return fmt.Sprintf("%s — должно быть ровно %s символов", field, e.Param())
	case "oneof":
		return fmt.Sprintf("%s — должно быть одним из: %s", field, e.Param())
	case "uuid":
		return fmt.Sprintf("%s — некорректный UUID", field)
	case "phone":
		return fmt.Sprintf("%s — некорректный телефон", field)
	case "date":
		return fmt.Sprintf("%s — некорректная дата (YYYY-MM-DD)", field)
	case "gt":
		return fmt.Sprintf("%s — должно быть больше %s", field, e.Param())
	case "gte":
		return fmt.Sprintf("%s — должно быть не меньше %s", field, e.Param())
	case "lt":
		return fmt.Sprintf("%s — должно быть меньше %s", field, e.Param())
	case "lte":
		return fmt.Sprintf("%s — должно быть не больше %s", field, e.Param())
	case "url":
		return fmt.Sprintf("%s — некорректный URL", field)
	default:
		return fmt.Sprintf("%s — не прошло проверку «%s»", field, e.Tag())
	}
}
