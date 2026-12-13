import * as yup from 'yup';

export const linkFormSchema = yup.object().shape({
  title: yup.string().min(2, 'title_min_length').max(100, 'title_max_length').required('title_required'),
  description: yup
    .string()
    .min(2, 'description_min_length')
    .max(300, 'description_max_length')
    .required('description_required'),
  tag: yup.string().defined().default('').max(20, 'Tag cannot exceed 20 characters'),
});

export const newLinkFormSchema = yup.object().shape({
  url: yup.string().url('url_pattern').required('url_required'),
});
